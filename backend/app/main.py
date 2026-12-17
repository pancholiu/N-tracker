"""FastAPI application. Run with `uvicorn app.main:app --reload` from backend/."""

from fastapi import FastAPI

from app import __version__
from app.api import assets, health, lots

app = FastAPI(title="N-tracker API", version=__version__)
app.include_router(health.router)
app.include_router(assets.router)
app.include_router(lots.router)
