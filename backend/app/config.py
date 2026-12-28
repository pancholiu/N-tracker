"""Application settings, read from environment variables and the repo-root `.env` file.

The field names match the variables docker-compose.yml already uses, so one `.env`
configures both the database container and the API.
"""

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import BeforeValidator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from sqlalchemy import URL

REPO_ROOT = Path(__file__).resolve().parents[2]


def split_commas(value: object) -> object:
    """Turn "a, b" into ["a", "b"], and "" into []. Pydantic checks any other type itself."""
    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]
    return value


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore")

    postgres_user: str = "ntracker"
    postgres_password: str = "ntracker"
    postgres_db: str = "ntracker"
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    # Origins of other sites whose pages may call the API. The web app isn't one of them:
    # it reaches the API through Vite's proxy. NoDecode because lists are JSON by default.
    cors_origins: Annotated[list[str], NoDecode, BeforeValidator(split_commas)] = []

    @property
    def test_database(self) -> str:
        return f"{self.postgres_db}_test"

    def database_url(self, database: str | None = None) -> URL:
        """URL for `database`, or for the main database when it is omitted."""
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.postgres_host,
            port=self.postgres_port,
            database=database or self.postgres_db,
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
