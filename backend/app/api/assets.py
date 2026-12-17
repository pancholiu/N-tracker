"""`/assets`: create, list and delete stocks. Deleting one deletes its lots (in the database)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Asset, Currency, Exchange

router = APIRouter(prefix="/assets", tags=["assets"])

DbSession = Annotated[Session, Depends(get_db)]


class AssetCreate(BaseModel):
    # "abc " and "ABC" are the same symbol, so the unique rule can't be dodged by case.
    symbol: Annotated[
        str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=20)
    ]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    exchange: Exchange
    currency: Currency


class AssetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    name: str
    exchange: Exchange
    currency: Currency


def get_asset_or_404(db: Session, asset_id: int) -> Asset:
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")
    return asset


@router.post("", status_code=status.HTTP_201_CREATED, responses={409: {"description": "Duplicate"}})
def create_asset(body: AssetCreate, db: DbSession) -> AssetRead:
    asset = Asset(**body.model_dump())
    db.add(asset)
    try:
        db.commit()
    except IntegrityError:
        # The only constraint that can fail here is uq_assets_symbol_exchange.
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"{body.symbol} already exists on {body.exchange}"
        ) from None
    return AssetRead.model_validate(asset)


@router.get("")
def list_assets(db: DbSession) -> list[AssetRead]:
    assets = db.scalars(select(Asset).order_by(Asset.symbol, Asset.exchange))
    return [AssetRead.model_validate(a) for a in assets]


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(asset_id: int, db: DbSession) -> None:
    db.delete(get_asset_or_404(db, asset_id))
    db.commit()
