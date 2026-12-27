"""Sales: recorded against one lot, listed across all stocks, deleted by their own id.

A lot's units left are computed from its sales, so deleting a sale gives them back.
"""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.assets import DbSession
from app.api.decimals import DecimalOut, Price, Quantity
from app.domain.sales import SaleInput, sale_gain, units_left
from app.models import Asset, Currency, Lot, Sale

router = APIRouter(tags=["sales"])


class SaleCreate(BaseModel):
    sold_on: date
    quantity: Quantity
    price: Price


class SaleRead(BaseModel):
    """A sale plus what a sales list shows about its lot and stock."""

    id: int
    lot_id: int
    asset_id: int
    symbol: str
    currency: Currency
    purchased_on: date  # "from the Dec 1 lot"
    sold_on: date
    quantity: Decimal
    price: Decimal
    realized_gain: DecimalOut


def sale_read(sale: Sale, lot: Lot, asset: Asset) -> SaleRead:
    return SaleRead(
        id=sale.id,
        lot_id=lot.id,
        asset_id=asset.id,
        symbol=asset.symbol,
        currency=asset.currency,
        purchased_on=lot.purchased_on,
        sold_on=sale.sold_on,
        quantity=sale.quantity,
        price=sale.price,
        realized_gain=sale_gain(lot.price, SaleInput(sale.quantity, sale.price)),
    )


@router.post(
    "/lots/{lot_id}/sales",
    status_code=status.HTTP_201_CREATED,
    responses={409: {"description": "Not enough units left"}},
)
def create_sale(lot_id: int, body: SaleCreate, db: DbSession) -> SaleRead:
    # Locks the lot's row until commit: a second sale of this lot waits here, and then
    # reads the first one's units as already sold. Must come before reading the sales.
    lot = db.scalar(select(Lot).where(Lot.id == lot_id).with_for_update())
    if lot is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lot not found")
    if body.sold_on < lot.purchased_on:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Sale date can't be before the purchase date ({lot.purchased_on})",
        )
    previous = db.scalars(select(Sale).where(Sale.lot_id == lot_id))
    left = units_left(lot.quantity, (SaleInput(s.quantity, s.price) for s in previous))
    if body.quantity > left:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Only {left.normalize():f} units left in this lot"
        )
    sale = Sale(lot_id=lot_id, **body.model_dump())
    db.add(sale)
    db.commit()
    # Reload so quantity/price come back at the column's scale ("5.00000000").
    db.refresh(sale)
    return sale_read(sale, lot, db.get_one(Asset, lot.asset_id))


@router.get("/sales")
def list_sales(db: DbSession, asset_id: int | None = None) -> list[SaleRead]:
    """Newest first. `asset_id` narrows the history to one stock."""
    query = (
        select(Sale, Lot, Asset)
        .join(Lot, Sale.lot_id == Lot.id)
        .join(Asset, Lot.asset_id == Asset.id)
        .order_by(Sale.sold_on.desc(), Sale.id.desc())
    )
    if asset_id is not None:
        query = query.where(Asset.id == asset_id)
    return [sale_read(sale, lot, asset) for sale, lot, asset in db.execute(query)]


@router.delete("/sales/{sale_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_sale(sale_id: int, db: DbSession) -> None:
    sale = db.get(Sale, sale_id)
    if sale is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sale not found")
    db.delete(sale)
    db.commit()
