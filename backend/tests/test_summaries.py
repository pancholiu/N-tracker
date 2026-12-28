"""Status and summaries in `/assets`, `/assets/{id}/lots` and `/portfolio`.

ABC from the mockup, without its sale (test_sales.py covers sales): Dec 1 (20 at $10),
Dec 2 (50 at $30), Dec 5 (30 at $19.50), logged at $20. Invested $2,285, worth $2,000.
Exact figures are domain/'s job (test_domain_*); these check the wiring and the units.
"""

from decimal import Decimal as D
from typing import Any

from fastapi.testclient import TestClient

ABC = {"symbol": "ABC", "name": "ABC Corp", "exchange": "NYSE", "currency": "USD"}
ABC_LOTS = [("2026-12-01", "20", "10"), ("2026-12-02", "50", "30"), ("2026-12-05", "30", "19.50")]


def create_stock(client: TestClient, lots: list[tuple[str, str, str]], **overrides: Any) -> int:
    asset_id: int = client.post("/assets", json={**ABC, **overrides}).json()["id"]
    for day, quantity, price in lots:
        lot = {"purchased_on": day, "quantity": quantity, "price": price}
        assert client.post(f"/assets/{asset_id}/lots", json=lot).status_code == 201
    return asset_id


def log_price(client: TestClient, asset_id: int, price: str) -> None:
    body = {"recorded_on": "2026-12-13", "price": price}
    assert client.post(f"/assets/{asset_id}/prices", json=body).status_code == 201


def lots_of(client: TestClient, asset_id: int) -> list[dict[str, Any]]:
    lots: list[dict[str, Any]] = client.get(f"/assets/{asset_id}/lots").json()
    return lots


def test_lots_come_sorted_with_status_and_percent_figures(client: TestClient) -> None:
    abc = create_stock(client, ABC_LOTS)
    log_price(client, abc, "20")

    lots = lots_of(client, abc)
    assert [(lot["purchased_on"], lot["status"]) for lot in lots] == [
        ("2026-12-01", "green"),
        ("2026-12-05", "amber"),
        ("2026-12-02", "red"),
    ]
    assert D(lots[0]["unrealized_gain"]) == D(200)  # 20 × (20 − 10)
    assert D(lots[0]["unrealized_pct"]) == D(100)  # a percent, not the ratio 1


def test_lots_without_price_have_no_status(client: TestClient) -> None:
    abc = create_stock(client, ABC_LOTS)

    lots = lots_of(client, abc)
    assert [lot["purchased_on"] for lot in lots] == ["2026-12-01", "2026-12-02", "2026-12-05"]
    assert {(lot["status"], lot["unrealized_gain"], lot["unrealized_pct"]) for lot in lots} == {
        (None, None, None)
    }


def test_zero_gain_is_written_in_plain_notation(client: TestClient) -> None:
    abc = create_stock(client, [("2026-12-01", "20", "20")])
    log_price(client, abc, "20")

    assert lots_of(client, abc)[0]["unrealized_gain"] == "0.00000000000000"  # not "0E-14"


def test_asset_summary(client: TestClient) -> None:
    log_price(client, create_stock(client, ABC_LOTS), "20")

    summary = client.get("/assets").json()[0]["summary"]
    assert (summary["current_price"], summary["price_date"]) == ("20.000000", "2026-12-13")
    assert D(summary["units_left"]) == D(100)
    assert D(summary["invested"]) == D(2285)
    assert D(summary["average_price"]) == D("22.85")
    assert D(summary["current_value"]) == D(2000)
    assert D(summary["unrealized_gain"]) == D(-285)
    assert D(summary["unrealized_pct"]) == D(-285) / D(2285) * 100
    assert (summary["green_count"], summary["open_lot_count"]) == (1, 3)
    shares = {status: D(share) for status, share in summary["unit_shares_pct"].items()}
    assert shares == {"green": D(20), "amber": D(30), "red": D(50)}


def test_asset_summary_without_price(client: TestClient) -> None:
    create_stock(client, ABC_LOTS)

    summary = client.get("/assets").json()[0]["summary"]
    assert D(summary["invested"]) == D(2285)
    assert summary["current_price"] is summary["price_date"] is None
    assert summary["current_value"] is summary["unrealized_gain"] is None
    assert summary["unit_shares_pct"] is None


def test_raising_the_margin_turns_green_lots_amber(client: TestClient) -> None:
    abc = create_stock(client, ABC_LOTS)
    log_price(client, abc, "20")

    client.put("/settings", json={"margin_pct": "150"})  # Dec 1 needs $25 now

    assert lots_of(client, abc)[0]["status"] == "amber"
    assert client.get("/assets").json()[0]["summary"]["green_count"] == 0


def test_portfolio_totals_per_currency(client: TestClient) -> None:
    log_price(client, create_stock(client, ABC_LOTS), "20")
    create_stock(client, [("2026-12-01", "10", "5")], symbol="XYZ")  # USD, no price
    create_stock(client, [], symbol="SQM", exchange="BCS", currency="CLP")

    totals = client.get("/portfolio").json()

    assert [t["currency"] for t in totals] == ["CLP", "USD"]
    assert D(totals[0]["invested"]) == D(0)
    assert totals[0]["unrealized_gain"] is totals[0]["unrealized_pct"] is None
    assert totals[0]["current_value"] is None
    usd = totals[1]
    assert D(usd["invested"]) == D(2335)  # XYZ's $50 counts here...
    assert D(usd["unrealized_gain"]) == D(-285)  # ...but not here,
    assert D(usd["unrealized_pct"]) == D(-285) / D(2285) * 100  # nor in the % base.
    assert D(usd["current_value"]) == D(2000)
    assert D(usd["priced_invested"]) == D(2285)


def test_empty_portfolio(client: TestClient) -> None:
    assert client.get("/portfolio").json() == []
