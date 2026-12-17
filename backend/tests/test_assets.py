"""`/assets`: create, list, delete, and the cascade to lots."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.models import Lot

ABC = {"symbol": "ABC", "name": "ABC Corp", "exchange": "NYSE", "currency": "USD"}


def create_asset(client: TestClient, **overrides: Any) -> dict[str, Any]:
    response = client.post("/assets", json={**ABC, **overrides})
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def add_lot(client: TestClient, asset_id: int) -> None:
    lot = {"purchased_on": "2026-12-01", "quantity": "20", "price": "10"}
    assert client.post(f"/assets/{asset_id}/lots", json=lot).status_code == 201


def test_create_normalizes_symbol(client: TestClient) -> None:
    asset = create_asset(client, symbol="  abc ", name=" ABC Corp ")
    assert asset["symbol"] == "ABC"
    assert asset["name"] == "ABC Corp"
    assert (asset["exchange"], asset["currency"]) == ("NYSE", "USD")


def test_symbol_is_unique_per_exchange(client: TestClient) -> None:
    create_asset(client)

    duplicate = client.post("/assets", json={**ABC, "symbol": "abc"})
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "ABC already exists on NYSE"

    # Same symbol on another exchange is a different stock.
    create_asset(client, exchange="TSX", currency="CAD")


def test_create_rejects_unknown_enum_values(client: TestClient) -> None:
    assert client.post("/assets", json={**ABC, "currency": "EUR"}).status_code == 422
    assert client.post("/assets", json={**ABC, "exchange": "LSE"}).status_code == 422
    assert client.post("/assets", json={**ABC, "symbol": "  "}).status_code == 422


def test_list_is_sorted_by_symbol(client: TestClient) -> None:
    create_asset(client, symbol="XYZ")
    create_asset(client, symbol="ABC")

    symbols = [a["symbol"] for a in client.get("/assets").json()]
    assert symbols == ["ABC", "XYZ"]


def test_delete_asset(client: TestClient) -> None:
    asset = create_asset(client)

    assert client.delete(f"/assets/{asset['id']}").status_code == 204
    assert client.get("/assets").json() == []
    assert client.delete(f"/assets/{asset['id']}").status_code == 404


def test_delete_asset_deletes_only_its_lots(client: TestClient, db_session: Session) -> None:
    abc = create_asset(client)
    xyz = create_asset(client, symbol="XYZ")
    add_lot(client, abc["id"])
    add_lot(client, abc["id"])
    add_lot(client, xyz["id"])

    client.delete(f"/assets/{abc['id']}")

    assert client.get(f"/assets/{abc['id']}/lots").status_code == 404
    assert len(client.get(f"/assets/{xyz['id']}/lots").json()) == 1
    assert db_session.scalar(select(func.count()).select_from(Lot)) == 1


def test_cascade_is_enforced_by_the_database(client: TestClient, db_session: Session) -> None:
    """Raw SQL, no ORM: the lots go away because of ON DELETE CASCADE itself."""
    asset = create_asset(client)
    add_lot(client, asset["id"])

    db_session.execute(text("DELETE FROM assets WHERE id = :id"), {"id": asset["id"]})

    assert db_session.scalar(text("SELECT count(*) FROM lots")) == 0
