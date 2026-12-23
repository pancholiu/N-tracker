"""Lots: create, list, delete and validation of quantity and price."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

ABC = {"symbol": "ABC", "name": "ABC Corp", "exchange": "NYSE", "currency": "USD"}
LOT = {"purchased_on": "2026-12-01", "quantity": "20", "price": "10.5"}


@pytest.fixture
def asset_id(client: TestClient) -> int:
    asset_id: int = client.post("/assets", json=ABC).json()["id"]
    return asset_id


def post_lot(client: TestClient, asset_id: int, **overrides: Any) -> Any:
    return client.post(f"/assets/{asset_id}/lots", json={**LOT, **overrides})


def test_create_lot_returns_decimals_as_strings(client: TestClient, asset_id: int) -> None:
    response = post_lot(client, asset_id)

    assert response.status_code == 201
    lot = response.json()
    assert lot["asset_id"] == asset_id
    assert lot["purchased_on"] == "2026-12-01"
    # Strings at the column's scale: NUMERIC(20, 8) and NUMERIC(20, 6).
    assert (lot["quantity"], lot["price"]) == ("20.00000000", "10.500000")


def test_create_lot_for_missing_asset(client: TestClient) -> None:
    assert post_lot(client, 999_999).status_code == 404


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("quantity", "0"),
        ("quantity", "-1"),
        ("price", "0"),
        ("price", "-10"),
        ("quantity", "0.000000001"),  # 9 decimals, column keeps 8
        ("price", "1.0000001"),  # 7 decimals, column keeps 6
        ("price", "abc"),
        ("price", "NaN"),
    ],
)
def test_create_lot_rejects_invalid_values(
    client: TestClient, asset_id: int, field: str, value: str
) -> None:
    assert post_lot(client, asset_id, **{field: value}).status_code == 422


@pytest.mark.parametrize("value", [10.5, 20, True])
def test_create_lot_rejects_json_numbers(client: TestClient, asset_id: int, value: Any) -> None:
    response = post_lot(client, asset_id, price=value)
    assert response.status_code == 422
    assert "must be a string" in response.text


def test_fractional_quantities_are_allowed(client: TestClient, asset_id: int) -> None:
    response = post_lot(client, asset_id, quantity="0.5")
    assert response.json()["quantity"] == "0.50000000"


def test_list_lots_by_purchase_date(client: TestClient, asset_id: int) -> None:
    post_lot(client, asset_id, purchased_on="2026-12-05")
    post_lot(client, asset_id, purchased_on="2026-12-01")

    dates = [lot["purchased_on"] for lot in client.get(f"/assets/{asset_id}/lots").json()]
    assert dates == ["2026-12-01", "2026-12-05"]


def test_list_lots_for_missing_asset(client: TestClient) -> None:
    assert client.get("/assets/999999/lots").status_code == 404


def test_delete_lot(client: TestClient, asset_id: int) -> None:
    keep = post_lot(client, asset_id).json()
    drop = post_lot(client, asset_id).json()

    assert client.delete(f"/lots/{drop['id']}").status_code == 204
    assert [lot["id"] for lot in client.get(f"/assets/{asset_id}/lots").json()] == [keep["id"]]
    assert client.delete(f"/lots/{drop['id']}").status_code == 404
