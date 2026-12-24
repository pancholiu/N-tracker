"""Prices: logged and listed under their asset, deleted by their own id.

The newest price is the asset's current price, so deleting it brings back the one before.
"""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.api.assets import DbSession, get_asset_or_404
from app.api.decimals import Price
from app.models import PriceRecord

router = APIRouter(tags=["prices"])


class PriceCreate(BaseModel):
    recorded_on: date
    price: Price


class PriceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    recorded_on: date
    price: Decimal


@router.post("/assets/{asset_id}/prices", status_code=status.HTTP_201_CREATED)
def log_price(asset_id: int, body: PriceCreate, db: DbSession) -> PriceRead:
    """Logs the price for that day, replacing any price already logged on it."""
    get_asset_or_404(db, asset_id)
    upsert = (
        insert(PriceRecord)
        .values(asset_id=asset_id, **body.model_dump())
        .on_conflict_do_update(
            constraint="uq_price_records_asset_id_recorded_on", set_={"price": body.price}
        )
        .returning(PriceRecord)
        # A replaced row may already be in the session: overwrite it with what came back.
        .execution_options(populate_existing=True)
    )
    record = db.scalars(upsert).one()
    db.commit()
    return PriceRead.model_validate(record)


@router.get("/assets/{asset_id}/prices")
def list_prices(asset_id: int, db: DbSession) -> list[PriceRead]:
    """Newest first: the first entry is the current price."""
    get_asset_or_404(db, asset_id)
    records = db.scalars(
        select(PriceRecord)
        .where(PriceRecord.asset_id == asset_id)
        .order_by(PriceRecord.recorded_on.desc())
    )
    return [PriceRead.model_validate(r) for r in records]


@router.delete("/prices/{price_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_price(price_id: int, db: DbSession) -> None:
    record = db.get(PriceRecord, price_id)
    if record is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Price not found")
    db.delete(record)
    db.commit()
