"""Sales: record, list, delete, the oversell check (concurrent sales included), the cascade,
and how they change lots, summaries and portfolio totals."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal as D
from typing import Any

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import Engine, delete, func, select, text
from sqlalchemy.orm import Session

from app.api.sales import SaleCreate, create_sale
from app.models import Asset, Currency, Exchange, Lot, Sale

ABC = {"symbol": "ABC", "name": "ABC Corp", "exchange": "NYSE", "currency": "USD"}
SALE = {"sold_on": "2026-12-10", "quantity": "5", "price": "18"}


def create_lot(client: TestClient, asset_id: int) -> int:
    lot = {"purchased_on": "2026-12-01", "quantity": "20", "price": "10"}
    lot_id: int = client.post(f"/assets/{asset_id}/lots", json=lot).json()["id"]
    return lot_id


@pytest.fixture
def asset_id(client: TestClient) -> int:
    asset_id: int = client.post("/assets", json=ABC).json()["id"]
    return asset_id


@pytest.fixture
def lot_id(client: TestClient, asset_id: int) -> int:
    return create_lot(client, asset_id)


def sell(client: TestClient, lot_id: int, **overrides: Any) -> Any:
    return client.post(f"/lots/{lot_id}/sales", json={**SALE, **overrides})


def test_create_sale(client: TestClient, asset_id: int, lot_id: int) -> None:
    response = sell(client, lot_id)

    assert response.status_code == 201
    sale = response.json()
    assert D(sale.pop("realized_gain")) == D(40)  # 5 × (18 − 10)
    assert sale.pop("id") > 0
    assert sale == {
        "lot_id": lot_id,
        "asset_id": asset_id,
        "symbol": "ABC",
        "currency": "USD",
        "purchased_on": "2026-12-01",
        "sold_on": "2026-12-10",
        "quantity": "5.00000000",
        "price": "18.000000",
    }


def test_selling_more_than_whats_left_is_a_conflict(client: TestClient, lot_id: int) -> None:
    sell(client, lot_id)

    response = sell(client, lot_id, quantity="15.00000001")
    assert response.status_code == 409
    assert response.json()["detail"] == "Only 15 units left in this lot"
    assert sell(client, lot_id, quantity="15").status_code == 201  # exactly what's left
    assert sell(client, lot_id, quantity="0.00000001").status_code == 409


def test_sale_date_cant_be_before_the_purchase(client: TestClient, lot_id: int) -> None:
    assert sell(client, lot_id, sold_on="2026-11-30").status_code == 422
    assert sell(client, lot_id, sold_on="2026-12-01").status_code == 201


@pytest.mark.parametrize(
    ("field", "value"), [("quantity", "0"), ("quantity", 5), ("price", "0"), ("price", "-1")]
)
def test_create_sale_rejects_invalid_values(
    client: TestClient, lot_id: int, field: str, value: Any
) -> None:
    assert sell(client, lot_id, **{field: value}).status_code == 422


def test_create_sale_for_missing_lot(client: TestClient) -> None:
    assert sell(client, 999_999).status_code == 404


def test_list_sales_newest_first_and_by_stock(client: TestClient, asset_id: int) -> None:
    abc_lot = create_lot(client, asset_id)
    xyz = client.post("/assets", json={**ABC, "symbol": "XYZ"}).json()["id"]
    xyz_lot = create_lot(client, xyz)
    newest = sell(client, abc_lot, sold_on="2026-12-12").json()
    oldest = sell(client, abc_lot, sold_on="2026-12-08").json()
    middle = sell(client, xyz_lot, sold_on="2026-12-10").json()

    assert client.get("/sales").json() == [newest, middle, oldest]
    assert client.get("/sales", params={"asset_id": asset_id}).json() == [newest, oldest]
    assert client.get("/sales", params={"asset_id": 999_999}).json() == []


def test_sales_change_lots_summary_and_portfolio(
    client: TestClient, asset_id: int, lot_id: int
) -> None:
    price = {"recorded_on": "2026-12-13", "price": "20"}
    client.post(f"/assets/{asset_id}/prices", json=price)
    sell(client, lot_id)

    [lot] = client.get(f"/assets/{asset_id}/lots").json()
    assert (D(lot["units_left"]), D(lot["quantity"])) == (D(15), D(20))
    assert D(lot["unrealized_gain"]) == D(150)  # 15 × (20 − 10)
    summary = client.get("/assets").json()[0]["summary"]
    assert (D(summary["units_left"]), D(summary["invested"])) == (D(15), D(150))
    assert D(summary["realized_gain"]) == D(40)
    assert D(client.get("/portfolio").json()[0]["realized_gain"]) == D(40)


def test_sold_out_lot_leaves_the_list_and_deleting_the_sale_restores_it(
    client: TestClient, asset_id: int, lot_id: int
) -> None:
    sale = sell(client, lot_id, quantity="20").json()
    assert client.get(f"/assets/{asset_id}/lots").json() == []
    assert D(client.get("/assets").json()[0]["summary"]["realized_gain"]) == D(160)

    assert client.delete(f"/sales/{sale['id']}").status_code == 204

    [lot] = client.get(f"/assets/{asset_id}/lots").json()
    assert D(lot["units_left"]) == D(20)
    assert D(client.get("/assets").json()[0]["summary"]["realized_gain"]) == D(0)
    assert client.delete(f"/sales/{sale['id']}").status_code == 404


@pytest.mark.parametrize("table", ["lots", "assets"])
def test_deleting_a_lot_or_its_asset_deletes_its_sales(
    client: TestClient, db_session: Session, lot_id: int, table: str
) -> None:
    sell(client, lot_id)

    db_session.execute(text(f"DELETE FROM {table}"))

    assert db_session.scalar(text("SELECT count(*) FROM sales")) == 0


def test_concurrent_sales_cant_oversell(engine: Engine) -> None:
    """Two 15-unit sales of a 20-unit lot overlap: the second waits, then gets a 409.

    Needs two real transactions, so it commits its rows and deletes them at the end
    instead of using the rolled-back `db_session`.
    """
    day = date(2026, 12, 1)
    asset = Asset(symbol="LOCK", name="Lock", exchange=Exchange.NYSE, currency=Currency.USD)
    with Session(engine) as setup:
        setup.add(asset)
        setup.flush()
        lot = Lot(asset_id=asset.id, purchased_on=day, quantity=D(20), price=D(10))
        setup.add(lot)
        setup.commit()
        asset_id, lot_id = asset.id, lot.id

    def second_sale() -> None:
        with Session(engine) as db:
            create_sale(lot_id, SaleCreate(sold_on=day, quantity="15", price="18"), db)

    try:
        with ThreadPoolExecutor() as pool, Session(engine) as first:
            first.add(Sale(lot_id=lot_id, sold_on=day, quantity=D(15), price=D(18)))
            first.flush()  # inserted but not committed: the second sale can't see it yet
            second = pool.submit(second_sale)
            with pytest.raises(TimeoutError):
                second.result(timeout=0.5)  # blocked on the lot's lock
            first.commit()
            with pytest.raises(HTTPException) as error:
                second.result(timeout=5)
        assert error.value.status_code == 409
        with Session(engine) as db:
            sold = db.scalar(select(func.sum(Sale.quantity)).where(Sale.lot_id == lot_id))
        assert sold == D(15)
    finally:
        with Session(engine) as db:
            db.execute(delete(Asset).where(Asset.id == asset_id))
            db.commit()
