"""Loads lots, their sales, current prices and the margin, and runs them through domain/.

Shared by `/assets` (summary on each card), `/assets/{id}/lots` (status per lot) and
`/portfolio` (totals per currency). Queries are per batch of assets, not per asset.
"""

from dataclasses import dataclass
from datetime import date

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.api.decimals import DecimalOut, to_percent
from app.domain.lots import LotInput, LotStatus, StockSummary, summarize_stock
from app.domain.sales import SaleInput, realized_gain, units_left
from app.models import AppSettings, Lot, PriceRecord, Sale


@dataclass(frozen=True)
class StockState:
    summary: StockSummary
    price: PriceRecord | None  # the current (newest) price; None if none was logged


def latest_prices(db: Session, asset_ids: list[int]) -> dict[int, PriceRecord]:
    """Newest price per asset, via PostgreSQL's DISTINCT ON."""
    prices = db.scalars(
        select(PriceRecord)
        .where(PriceRecord.asset_id.in_(asset_ids))
        .ext(distinct_on(PriceRecord.asset_id))
        .order_by(PriceRecord.asset_id, PriceRecord.recorded_on.desc())
    )
    return {p.asset_id: p for p in prices}


def sales_by_lot(db: Session, asset_ids: list[int]) -> dict[int, list[SaleInput]]:
    """Lots with no sales have no entry."""
    sales: dict[int, list[SaleInput]] = {}
    for sale in db.scalars(select(Sale).join(Lot).where(Lot.asset_id.in_(asset_ids))):
        sales.setdefault(sale.lot_id, []).append(SaleInput(sale.quantity, sale.price))
    return sales


def stock_states(db: Session, asset_ids: list[int]) -> dict[int, StockState]:
    margin = db.get_one(AppSettings, 1).margin_pct / 100  # domain/ takes 5% as 0.05
    prices = latest_prices(db, asset_ids)
    sales = sales_by_lot(db, asset_ids)
    lots: dict[int, list[LotInput]] = {asset_id: [] for asset_id in asset_ids}
    for lot in db.scalars(select(Lot).where(Lot.asset_id.in_(asset_ids))):
        lot_sales = sales.get(lot.id, [])
        lots[lot.asset_id].append(
            LotInput(
                lot.id,
                lot.purchased_on,
                lot.quantity,
                lot.price,
                units_left=units_left(lot.quantity, lot_sales),
                realized_gain=realized_gain(lot.price, lot_sales),
            )
        )
    states = {}
    for asset_id in asset_ids:
        price = prices.get(asset_id)
        summary = summarize_stock(lots[asset_id], price.price if price else None, margin)
        states[asset_id] = StockState(summary, price)
    return states


class StatusShares(BaseModel):
    """Each status's share of the units left, as percents. The color bar's widths."""

    green: DecimalOut
    amber: DecimalOut
    red: DecimalOut


class StockSummaryRead(BaseModel):
    current_price: DecimalOut | None
    price_date: date | None  # "Updated Dec 13"
    units_left: DecimalOut
    invested: DecimalOut
    average_price: DecimalOut | None  # None when no units are left
    current_value: DecimalOut | None  # None until a price is logged
    unrealized_gain: DecimalOut | None  # None until a price is logged
    unrealized_pct: DecimalOut | None
    realized_gain: DecimalOut  # from past sales; 0 when there are none
    green_count: int  # "1 of 3 green": green_count of open_lot_count
    open_lot_count: int
    unit_shares_pct: StatusShares | None  # None until a price is logged


def summary_read(state: StockState) -> StockSummaryRead:
    s = state.summary
    shares = None
    if s.unit_shares:
        shares = StatusShares(
            green=s.unit_shares[LotStatus.GREEN] * 100,
            amber=s.unit_shares[LotStatus.AMBER] * 100,
            red=s.unit_shares[LotStatus.RED] * 100,
        )
    return StockSummaryRead(
        current_price=state.price.price if state.price else None,
        price_date=state.price.recorded_on if state.price else None,
        units_left=s.units_left,
        invested=s.invested,
        average_price=s.average_price,
        current_value=s.current_value,
        unrealized_gain=s.unrealized_gain,
        unrealized_pct=to_percent(s.unrealized_pct),
        realized_gain=s.realized_gain,
        green_count=s.green_count,
        open_lot_count=s.open_lot_count,
        unit_shares_pct=shares,
    )
