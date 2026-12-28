"""Portfolio totals per currency, including stocks with no price logged yet."""

from datetime import date
from decimal import Decimal as D

from app.domain.lots import LotInput, StockSummary, summarize_stock
from app.domain.portfolio import CurrencyTotals, total_stocks, totals_by_currency

MARGIN = D("0.05")


def stock(price: str, units: int, current: str | None) -> StockSummary:
    lot = LotInput(1, date(2026, 12, 1), quantity=D(units), price=D(price), units_left=D(units))
    return summarize_stock([lot], D(current) if current else None, MARGIN)


def test_total_adds_up_priced_stocks() -> None:
    # 10 × $10 now at $12 (+$20), 5 × $40 now at $30 (−$50): −$30 over $300.
    totals = total_stocks([stock("10", 10, "12"), stock("40", 5, "30")])

    assert totals == CurrencyTotals(D(300), D(-30), D(-30) / D(300), D(0), D(270), D(300))


def test_unpriced_stock_counts_toward_invested_only() -> None:
    totals = total_stocks([stock("10", 10, "12"), stock("100", 1, None)])

    assert totals.invested == D(200)
    assert totals.current_value == D(120)
    assert totals.priced_invested == D(100)
    assert totals.unrealized_gain == D(20)
    assert totals.unrealized_pct == D(20) / D(100)  # over the priced stock's $100 only


def test_no_priced_stock_means_no_unrealized_figures() -> None:
    totals = total_stocks([stock("10", 10, None)])

    assert totals == CurrencyTotals(D(100), None, None, D(0), None, D(0))


def test_priced_stocks_with_nothing_invested_have_no_percent() -> None:
    totals = total_stocks([summarize_stock([], D(5), MARGIN)])

    assert totals == CurrencyTotals(D(0), D(0), None, D(0), D(0), D(0))


def test_totals_by_currency_never_mixes_currencies() -> None:
    totals = totals_by_currency(
        [
            ("USD", stock("10", 10, "12")),
            ("CLP", stock("1000", 2, None)),
            ("USD", stock("5", 2, "5")),
        ]
    )

    assert list(totals) == ["CLP", "USD"]
    assert totals["CLP"] == CurrencyTotals(D(2000), None, None, D(0), None, D(0))
    assert totals["USD"] == CurrencyTotals(D(110), D(20), D(20) / D(110), D(0), D(130), D(110))
