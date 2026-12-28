"""Portfolio totals: per-stock summaries added up per currency.

Amounts in different currencies are never added together. A stock with no price logged
counts toward invested, but is left out of the current value and the unrealized figures
(gain and its %), so one new stock doesn't blank its currency's total. Realized gain
counts every stock.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from app.domain.lots import ZERO, StockSummary


@dataclass(frozen=True)
class CurrencyTotals:
    invested: Decimal  # every stock
    unrealized_gain: Decimal | None  # priced stocks only; None when none has a price
    unrealized_pct: Decimal | None  # gain ÷ what's invested in the priced stocks
    realized_gain: Decimal  # every stock
    current_value: Decimal | None  # priced stocks only; None when none has a price
    priced_invested: Decimal  # priced stocks only: current value − this = unrealized gain


def total_stocks(summaries: list[StockSummary]) -> CurrencyTotals:
    invested = sum((s.invested for s in summaries), ZERO)
    realized = sum((s.realized_gain for s in summaries), ZERO)
    priced = [(s.current_value, s.invested) for s in summaries if s.current_value is not None]
    if not priced:
        return CurrencyTotals(
            invested,
            unrealized_gain=None,
            unrealized_pct=None,
            realized_gain=realized,
            current_value=None,
            priced_invested=ZERO,
        )
    current_value = sum((v for v, _ in priced), ZERO)
    priced_invested = sum((i for _, i in priced), ZERO)
    gain = current_value - priced_invested
    return CurrencyTotals(
        invested,
        unrealized_gain=gain,
        unrealized_pct=gain / priced_invested if priced_invested > 0 else None,
        realized_gain=realized,
        current_value=current_value,
        priced_invested=priced_invested,
    )


def totals_by_currency(stocks: Iterable[tuple[str, StockSummary]]) -> dict[str, CurrencyTotals]:
    """`stocks` pairs each stock's currency with its summary. Keys come out sorted."""
    grouped: dict[str, list[StockSummary]] = {}
    for currency, summary in stocks:
        grouped.setdefault(currency, []).append(summary)
    return {currency: total_stocks(grouped[currency]) for currency in sorted(grouped)}
