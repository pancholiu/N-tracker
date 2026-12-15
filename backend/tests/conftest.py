"""Shared fixtures: a migrated test database and one rolled-back transaction per test."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.main import app

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


def ensure_database_exists(name: str) -> None:
    """CREATE DATABASE can't run inside a transaction, hence AUTOCOMMIT."""
    admin = create_engine(get_settings().database_url(), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        found = conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": name})
        if not found:
            conn.execute(text(f'CREATE DATABASE "{name}"'))
    admin.dispose()


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    settings = get_settings()
    ensure_database_exists(settings.test_database)
    test_engine = create_engine(settings.database_url(settings.test_database))
    with test_engine.begin() as conn:
        config = Config(ALEMBIC_INI)
        config.attributes["connection"] = conn
        command.upgrade(config, "head")
    yield test_engine
    test_engine.dispose()


@pytest.fixture
def db_session(engine: Engine) -> Iterator[Session]:
    """A session whose commits become SAVEPOINTs inside an outer transaction.

    The outer transaction is rolled back after the test, so nothing a test writes,
    commits included, survives into the next one.
    """
    with engine.connect() as connection:
        transaction = connection.begin()
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        yield session
        session.close()
        transaction.rollback()


@pytest.fixture
def client(db_session: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
