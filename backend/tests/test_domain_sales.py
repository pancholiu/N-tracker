"""Domain rules for sales, with the mockup's: 5 of ABC's 20 Dec 1 units, bought at $10,
sold at $18 for +$40."""

from datetime import date
from decimal import Decimal as D

import pytest

from app.domain.lots import LotInput, summarize_stock
from app.domain.portfolio import total_stocks
from app.domain.sales import SaleInput, realized_gain, sale_gain, units_left

MARGIN = D("0.05")
ABC_SALE = SaleInput(quantity=D(5), price=D(18))


@pytest.mark.parametrize(
    ("sales", "left"),
    [
        ([], D(20)),
        ([ABC_SALE], D(15)),
        ([ABC_SALE, SaleInput(D("0.5"), D(20))], D("14.5")),
        ([ABC_SALE, SaleInput(D(15), D(20))], D(0)),
    ],
)
def test_units_left(sales: list[SaleInput], left: D) -> None:
    assert units_left(D(20), sales) == left


@pytest.mark.parametrize(("sold_at", "gain"), [("18", D(40)), ("10", D(0)), ("8.50", D("-7.5"))])
def test_sale_gain(sold_at: str, gain: D) -> None:
    assert sale_gain(D(10), SaleInput(D(5), D(sold_at))) == gain


def test_realized_gain_adds_up_gains_and_losses() -> None:
    assert realized_gain(D(10), [ABC_SALE, SaleInput(D(2), D(9))]) == D(38)
    assert realized_gain(D(10), []) == D(0)


def test_summary_realized_gain_includes_sold_out_lots_and_needs_no_price() -> None:
    day = date(2026, 12, 1)
    open_lot = LotInput(1, day, D(20), D(10), units_left=D(15), realized_gain=D(40))
    sold_out = LotInput(2, day, D(10), D(5), units_left=D(0), realized_gain=D(-7))

    summary = summarize_stock([open_lot, sold_out], None, MARGIN)

    assert summary.realized_gain == D(33)
    assert summary.invested == D(150)  # only the units still held
    assert total_stocks([summary, summary]).realized_gain == D(66)
