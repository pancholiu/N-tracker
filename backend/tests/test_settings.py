"""`/settings`: the margin, as a percent, 0 to 1000."""

from typing import Any

import pytest
from fastapi.testclient import TestClient


def test_margin_defaults_to_5_percent(client: TestClient) -> None:
    assert client.get("/settings").json() == {"margin_pct": "5.00"}


@pytest.mark.parametrize(
    ("value", "stored"), [("150", "150.00"), ("0", "0.00"), ("1000", "1000.00")]
)
def test_update_margin(client: TestClient, value: str, stored: str) -> None:
    response = client.put("/settings", json={"margin_pct": value})

    assert response.status_code == 200
    assert response.json() == {"margin_pct": stored}
    assert client.get("/settings").json() == {"margin_pct": stored}


@pytest.mark.parametrize("value", ["-1", "1000.01", "5.001", "abc", 5])
def test_update_rejects_invalid_margins(client: TestClient, value: Any) -> None:
    assert client.put("/settings", json={"margin_pct": value}).status_code == 422
    assert client.get("/settings").json() == {"margin_pct": "5.00"}
