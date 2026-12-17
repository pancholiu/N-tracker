"""Lots (purchases): created and listed under their asset, deleted by their own id."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.assets import DbSession, get_asset_or_404
from app.api.decimals import Price, Quantity
from app.models import Lot

router = APIRouter(tags=["lots"])


class LotCreate(BaseModel):
    purchased_on: date
    quantity: Quantity
    price: Price


class LotRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    purchased_on: date
    quantity: Decimal  # serialized as a JSON string
    price: Decimal


@router.post("/assets/{asset_id}/lots", status_code=status.HTTP_201_CREATED)
def create_lot(asset_id: int, body: LotCreate, db: DbSession) -> LotRead:
    get_asset_or_404(db, asset_id)
    lot = Lot(asset_id=asset_id, **body.model_dump())
    db.add(lot)
    db.commit()
    # Reload so quantity/price come back at the column's scale ("20.00000000").
    db.refresh(lot)
    return LotRead.model_validate(lot)


@router.get("/assets/{asset_id}/lots")
def list_lots(asset_id: int, db: DbSession) -> list[LotRead]:
    get_asset_or_404(db, asset_id)
    lots = db.scalars(
        select(Lot).where(Lot.asset_id == asset_id).order_by(Lot.purchased_on, Lot.id)
    )
    return [LotRead.model_validate(lot) for lot in lots]


@router.delete("/lots/{lot_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lot(lot_id: int, db: DbSession) -> None:
    lot = db.get(Lot, lot_id)
    if lot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lot not found")
    db.delete(lot)
    db.commit()
