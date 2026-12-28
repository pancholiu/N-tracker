"""`/portfolio`: invested, current value and gains per currency, computed by domain/."""

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.api.assets import DbSession
from app.api.decimals import DecimalOut, to_percent
from app.api.summaries import stock_states
from app.domain.portfolio import totals_by_currency
from app.models import Asset, Currency

router = APIRouter(prefix="/portfolio", tags=["portfolio"])


class CurrencyTotalsRead(BaseModel):
    """Stocks with no price yet count toward invested, not toward the current value,
    priced_invested or the unrealized figures."""

    currency: Currency
    invested: DecimalOut
    unrealized_gain: DecimalOut | None  # None when no stock in this currency has a price
    unrealized_pct: DecimalOut | None
    realized_gain: DecimalOut
    current_value: DecimalOut | None  # None when no stock in this currency has a price
    priced_invested: DecimalOut


@router.get("")
def read_portfolio(db: DbSession) -> list[CurrencyTotalsRead]:
    """One entry per currency that has at least one stock, sorted by currency code."""
    assets = list(db.scalars(select(Asset)))
    states = stock_states(db, [a.id for a in assets])
    totals = totals_by_currency((a.currency, states[a.id].summary) for a in assets)
    return [
        CurrencyTotalsRead(
            currency=Currency(currency),
            invested=t.invested,
            unrealized_gain=t.unrealized_gain,
            unrealized_pct=to_percent(t.unrealized_pct),
            realized_gain=t.realized_gain,
            current_value=t.current_value,
            priced_invested=t.priced_invested,
        )
        for currency, t in totals.items()
    ]
