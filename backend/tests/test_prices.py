"""Prices: log (one per day), history, delete, and the cascade from assets."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

ABC = {"symbol": "ABC", "name": "ABC Corp", "exchange": "NYSE", "currency": "USD"}


@pytest.fixture
def asset_id(client: TestClient) -> int:
    asset_id: int = client.post("/assets", json=ABC).json()["id"]
    return asset_id


def log_price(client: TestClient, asset_id: int, day: str, price: Any) -> Any:
    return client.post(f"/assets/{asset_id}/prices", json={"recorded_on": day, "price": price})


def current_price(client: TestClient) -> tuple[str | None, str | None]:
    summary = client.get("/assets").json()[0]["summary"]
    return summary["current_price"], summary["price_date"]


def test_log_price(client: TestClient, asset_id: int) -> None:
    response = log_price(client, asset_id, "2026-12-13", "20")

    assert response.status_code == 201
    body = response.json()
    assert (body["asset_id"], body["recorded_on"], body["price"]) == (
        asset_id,
        "2026-12-13",
        "20.000000",
    )


def test_same_day_replaces_the_price(client: TestClient, asset_id: int) -> None:
    first = log_price(client, asset_id, "2026-12-13", "20").json()
    second = log_price(client, asset_id, "2026-12-13", "21.5").json()

    assert second["id"] == first["id"]
    assert second["price"] == "21.500000"
    assert [p["price"] for p in client.get(f"/assets/{asset_id}/prices").json()] == ["21.500000"]


def test_history_is_newest_first_and_newest_is_current(client: TestClient, asset_id: int) -> None:
    log_price(client, asset_id, "2026-12-13", "20")
    log_price(client, asset_id, "2026-12-01", "18")  # backfilled: older, so not current

    history = client.get(f"/assets/{asset_id}/prices").json()
    assert [p["recorded_on"] for p in history] == ["2026-12-13", "2026-12-01"]
    assert current_price(client) == ("20.000000", "2026-12-13")


def test_deleting_the_latest_price_restores_the_previous(client: TestClient, asset_id: int) -> None:
    log_price(client, asset_id, "2026-12-12", "19")
    latest = log_price(client, asset_id, "2026-12-13", "20").json()

    assert client.delete(f"/prices/{latest['id']}").status_code == 204
    assert current_price(client) == ("19.000000", "2026-12-12")
    assert client.delete(f"/prices/{latest['id']}").status_code == 404


@pytest.mark.parametrize("price", ["0", "-1", "1.0000001", 20, None])
def test_log_price_rejects_invalid_values(client: TestClient, asset_id: int, price: Any) -> None:
    assert log_price(client, asset_id, "2026-12-13", price).status_code == 422


def test_missing_asset(client: TestClient) -> None:
    assert log_price(client, 999_999, "2026-12-13", "20").status_code == 404
    assert client.get("/assets/999999/prices").status_code == 404


def test_deleting_an_asset_deletes_its_prices(
    client: TestClient, db_session: Session, asset_id: int
) -> None:
    log_price(client, asset_id, "2026-12-13", "20")

    db_session.execute(text("DELETE FROM assets WHERE id = :id"), {"id": asset_id})

    assert db_session.scalar(text("SELECT count(*) FROM price_records")) == 0
