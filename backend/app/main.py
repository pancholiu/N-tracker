"""FastAPI application. Run with `uvicorn app.main:app --reload` from backend/."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api import assets, health, lots, portfolio, prices, sales, settings
from app.config import Settings, get_settings


def create_app(config: Settings) -> FastAPI:
    app = FastAPI(title="N-tracker API", version=__version__)
    if config.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=config.cors_origins,
            allow_methods=["*"],
            allow_headers=["*"],
        )
    app.include_router(health.router)
    app.include_router(assets.router)
    app.include_router(lots.router)
    app.include_router(prices.router)
    app.include_router(sales.router)
    app.include_router(settings.router)
    app.include_router(portfolio.router)
    return app


app = create_app(get_settings())
