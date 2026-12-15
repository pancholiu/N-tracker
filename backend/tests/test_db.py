"""The test harness itself: settings, migrations and per-test rollback."""

import pytest
from sqlalchemy import Engine, inspect, text
from sqlalchemy.orm import Session

from app.config import Settings


def test_database_url_reads_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("POSTGRES_HOST", "db.example")
    monkeypatch.setenv("POSTGRES_PORT", "6543")
    monkeypatch.delenv("POSTGRES_DB", raising=False)
    settings = Settings(_env_file=None)

    url = settings.database_url()

    assert url.drivername == "postgresql+psycopg"
    assert (url.host, url.port, url.database) == ("db.example", 6543, "ntracker")
    assert settings.database_url("other").database == "other"
    assert settings.test_database == "ntracker_test"


def test_migrations_ran(engine: Engine) -> None:
    assert "alembic_version" in inspect(engine).get_table_names()


def test_commits_inside_a_test_are_rolled_back(db_session: Session, engine: Engine) -> None:
    db_session.execute(text("CREATE TABLE rollback_probe (id int)"))
    db_session.execute(text("INSERT INTO rollback_probe VALUES (1)"))
    db_session.commit()

    # The test's own session sees the row...
    assert db_session.scalar(text("SELECT count(*) FROM rollback_probe")) == 1
    # ...but its commit was only a SAVEPOINT: other connections don't see the table.
    with engine.connect() as other:
        assert "rollback_probe" not in inspect(other).get_table_names()
