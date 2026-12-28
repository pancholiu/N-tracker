import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

ALLOWED = "http://192.168.1.20:5173"


def allowed_origin(config: Settings, origin: str) -> str | None:
    """What a browser on `origin` is told when it asks to POST to the API."""
    # A preflight never reaches an endpoint, so this needs no database.
    response = TestClient(create_app(config)).options(
        "/assets", headers={"Origin": origin, "Access-Control-Request-Method": "POST"}
    )
    return response.headers.get("access-control-allow-origin")


@pytest.mark.parametrize(
    ("value", "origins"),
    [
        ("", []),
        (ALLOWED, [ALLOWED]),
        (f"{ALLOWED}, http://localhost:3000,", [ALLOWED, "http://localhost:3000"]),
    ],
)
def test_origins_are_read_from_the_environment(
    monkeypatch: pytest.MonkeyPatch, value: str, origins: list[str]
) -> None:
    monkeypatch.setenv("CORS_ORIGINS", value)
    assert Settings().cors_origins == origins


def test_only_the_configured_origins_are_allowed() -> None:
    config = Settings(cors_origins=[ALLOWED])
    assert allowed_origin(config, ALLOWED) == ALLOWED
    assert allowed_origin(config, "http://evil.test") is None


def test_no_origin_is_allowed_by_default() -> None:
    assert allowed_origin(Settings(cors_origins=[]), ALLOWED) is None
