"""Domain rules for lots: status, unrealized figures, order and the per-stock summary.

Most cases use ABC from the mockup: current price $20, 5% margin, and three lots:
Dec 1 (20 bought at $10, 5 sold so 15 left), Dec 2 (50 at $30), Dec 5 (30 at $19.50).
"""

from datetime import date
from decimal import Decimal as D

import pytest

from app.domain.lots import (
    LotInput,
    LotStatus,
    lot_figures,
    lot_status,
    sort_lots,
    summarize_stock,
)

MARGIN = D("0.05")
DEC_1 = LotInput(1, date(2026, 12, 1), quantity=D(20), price=D(10), units_left=D(15))
DEC_2 = LotInput(2, date(2026, 12, 2), quantity=D(50), price=D(30), units_left=D(50))
DEC_5 = LotInput(3, date(2026, 12, 5), quantity=D(30), price=D("19.50"), units_left=D(30))
ABC = [DEC_1, DEC_2, DEC_5]
SOLD_OUT = LotInput(4, date(2026, 11, 20), quantity=D(10), price=D(5), units_left=D(0))


@pytest.mark.parametrize(
    ("purchase", "current", "margin", "expected"),
    [
        ("10", "20", "0.05", LotStatus.GREEN),  # ABC Dec 1
        ("19.50", "20", "0.05", LotStatus.AMBER),  # ABC Dec 5
        ("30", "20", "0.05", LotStatus.RED),  # ABC Dec 2
        ("10", "10.5", "0.05", LotStatus.GREEN),  # exactly at the margin
        ("10", "10.499999", "0.05", LotStatus.AMBER),  # just below the margin
        ("10", "10", "0.05", LotStatus.RED),  # break-even is not a gain
        ("10", "10.000001", "0.05", LotStatus.AMBER),  # smallest gain
        ("10", "10", "0", LotStatus.GREEN),  # zero margin: break-even is enough
        ("10", "20", "1.5", LotStatus.AMBER),  # the 150% margin from stage 2.3's review
    ],
)
def test_lot_status(purchase: str, current: str, margin: str, expected: LotStatus) -> None:
    assert lot_status(D(purchase), D(current), D(margin)) == expected


@pytest.mark.parametrize(
    ("lot", "gain", "pct"),
    [
        (DEC_1, D(150), D(1)),  # 15 × (20 − 10), +100%
        (DEC_5, D(15), D("0.5") / D("19.50")),  # +2.6%
        (DEC_2, D(-500), D(-10) / D(30)),  # −33.3%
        (SOLD_OUT, D(0), D(3)),  # nothing left, so no gain, but the % still says how it's doing
    ],
)
def test_lot_figures(lot: LotInput, gain: D, pct: D) -> None:
    figures = lot_figures(lot, D(20), MARGIN)

    assert (figures.unrealized_gain, figures.unrealized_pct) == (gain, pct)


def test_lot_figures_without_price() -> None:
    figures = lot_figures(DEC_1, None, MARGIN)

    assert (figures.status, figures.unrealized_gain, figures.unrealized_pct) == (None, None, None)


def test_sort_lots_green_amber_red_then_date() -> None:
    later_green = LotInput(5, date(2026, 12, 3), quantity=D(1), price=D(1), units_left=D(1))
    figures = [lot_figures(lot, D(20), MARGIN) for lot in [*ABC, later_green]]

    # Dec 1 and Dec 3 are green, Dec 5 amber, Dec 2 red.
    assert [f.lot.id for f in sort_lots(figures)] == [1, 5, 3, 2]


def test_sort_lots_drops_sold_out_and_without_price_sorts_by_date() -> None:
    figures = [lot_figures(lot, None, MARGIN) for lot in [*ABC, SOLD_OUT]]

    assert [f.lot.id for f in sort_lots(figures)] == [1, 2, 3]


def test_summary_of_abc_matches_the_mockup() -> None:
    summary = summarize_stock(ABC, D(20), MARGIN)

    assert [f.lot.purchased_on.day for f in summary.lots] == [1, 5, 2]
    assert summary.units_left == D(95)
    assert summary.invested == D("2235.00")  # 15 × 10 + 50 × 30 + 30 × 19.50
    assert summary.average_price == D("2235") / D(95)
    assert f"{summary.average_price:.2f}" == "23.53"
    assert summary.current_value == D("1900.00")  # 95 × 20
    assert summary.unrealized_gain == D(-335)
    assert summary.unrealized_pct == D(-335) / D(2235)
    assert f"{summary.unrealized_pct:.3f}" == "-0.150"
    assert (summary.green_count, summary.open_lot_count) == (1, 3)  # "1 of 3 green"
    assert summary.unit_shares == {
        LotStatus.GREEN: D(15) / D(95),
        LotStatus.AMBER: D(30) / D(95),
        LotStatus.RED: D(50) / D(95),
    }


def test_summary_ignores_sold_out_lots() -> None:
    with_sold_out = summarize_stock([*ABC, SOLD_OUT], D(20), MARGIN)
    without = summarize_stock(ABC, D(20), MARGIN)

    assert with_sold_out == without


def test_summary_without_price() -> None:
    summary = summarize_stock(ABC, None, MARGIN)

    assert [f.lot.id for f in summary.lots] == [1, 2, 3]  # by date only
    assert (summary.invested, summary.units_left) == (D("2235.00"), D(95))
    assert summary.average_price == D("2235") / D(95)
    assert summary.current_value is summary.unrealized_gain is summary.unrealized_pct is None
    assert (summary.green_count, summary.open_lot_count) == (0, 3)
    assert summary.unit_shares == {}


def test_summary_with_every_unit_sold() -> None:
    summary = summarize_stock([SOLD_OUT], D(20), MARGIN)

    assert summary.lots == []
    assert (summary.units_left, summary.invested) == (D(0), D(0))
    assert summary.average_price is None
    assert summary.unrealized_gain == D(0)
    assert summary.unrealized_pct is None  # nothing invested to divide by
    assert (summary.green_count, summary.open_lot_count) == (0, 0)
    assert summary.unit_shares == {}


def test_summary_of_a_stock_with_no_lots() -> None:
    summary = summarize_stock([], None, MARGIN)

    assert (summary.lots, summary.units_left, summary.average_price) == ([], D(0), None)
