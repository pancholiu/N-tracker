"""Smoke tests: prove the package imports and the toolchain runs end to end."""

import tomllib
from pathlib import Path

import app


def test_package_imports() -> None:
    assert app.__version__


def test_version_matches_pyproject() -> None:
    pyproject = Path(__file__).resolve().parents[1] / "pyproject.toml"
    project = tomllib.loads(pyproject.read_text(encoding="utf-8"))["project"]
    assert project["version"] == app.__version__
