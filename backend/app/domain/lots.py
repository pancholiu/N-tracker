"""Lot status, unrealized figures and the per-stock summary.

Conventions:
- Money, quantities and ratios are `Decimal`s, never rounded here: formatting rounds for display.
- Margins and percentages are ratios: 5% is `Decimal("0.05")`, -15% is `Decimal("-0.15")`.
- `current_price is None` means no price has been logged yet: status and unrealized
  figures are then `None`, while invested, units and average price are still computed.
- Every per-stock figure except realized gain counts only units still held. Fully sold
  lots (no units left) are left out of the lot order, the green count and the status shares.
- Realized gain comes from the units already sold, so it includes fully sold lots and
  doesn't need a current price.
"""

import enum
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

ZERO = Decimal(0)


class LotStatus(enum.StrEnum):
    GREEN = "green"  # gain at or above the margin: worth selling
    AMBER = "amber"  # gain, but below the margin
    RED = "red"  # no gain, or a loss


# Display order: lots worth selling first.
STATUS_ORDER = (LotStatus.GREEN, LotStatus.AMBER, LotStatus.RED)


@dataclass(frozen=True)
class LotInput:
    """The values of one purchase that the rules need. `units_left` excludes units sold,
    and `realized_gain` is what those sold units gained (both from sales.py)."""

    id: int
    purchased_on: date
    quantity: Decimal
    price: Decimal
    units_left: Decimal
    realized_gain: Decimal = ZERO


@dataclass(frozen=True)
class LotFigures:
    lot: LotInput
    status: LotStatus | None
    unrealized_gain: Decimal | None  # units left × (current price − purchase price)
    unrealized_pct: Decimal | None  # gain ÷ (units left × purchase price)


@dataclass(frozen=True)
class StockSummary:
    lots: list[LotFigures]  # lots with units left, in display order
    units_left: Decimal
    invested: Decimal  # Σ units left × purchase price
    average_price: Decimal | None  # None when no units are left
    current_value: Decimal | None  # units left × current price
    unrealized_gain: Decimal | None  # current value − invested
    unrealized_pct: Decimal | None  # gain ÷ invested; None when nothing is invested
    realized_gain: Decimal  # from every lot's sales, fully sold lots included
    green_count: int
    open_lot_count: int
    unit_shares: dict[LotStatus, Decimal]  # each status's share of units left; empty if no price


def lot_status(purchase_price: Decimal, current_price: Decimal, margin: Decimal) -> LotStatus:
    """Green at or above purchase × (1 + margin), red at or below purchase, amber in between."""
    if current_price >= purchase_price * (1 + margin):
        return LotStatus.GREEN
    if current_price <= purchase_price:
        return LotStatus.RED
    return LotStatus.AMBER


def lot_figures(lot: LotInput, current_price: Decimal | None, margin: Decimal) -> LotFigures:
    if current_price is None:
        return LotFigures(lot, status=None, unrealized_gain=None, unrealized_pct=None)
    return LotFigures(
        lot,
        status=lot_status(lot.price, current_price, margin),
        unrealized_gain=lot.units_left * (current_price - lot.price),
        # Same as gain ÷ cost of the units left, but defined for a fully sold lot too.
        unrealized_pct=(current_price - lot.price) / lot.price,
    )


def _display_key(figures: LotFigures) -> tuple[int, date, int]:
    rank = STATUS_ORDER.index(figures.status) if figures.status is not None else 0
    return (rank, figures.lot.purchased_on, figures.lot.id)


def sort_lots(figures: list[LotFigures]) -> list[LotFigures]:
    """Green, then amber, then red; by purchase date within each. Drops fully sold lots."""
    return sorted((f for f in figures if f.lot.units_left > 0), key=_display_key)


def summarize_stock(
    lots: list[LotInput], current_price: Decimal | None, margin: Decimal
) -> StockSummary:
    ordered = sort_lots([lot_figures(lot, current_price, margin) for lot in lots])
    units_left = sum((f.lot.units_left for f in ordered), ZERO)
    invested = sum((f.lot.units_left * f.lot.price for f in ordered), ZERO)

    current_value: Decimal | None = None
    unrealized_gain: Decimal | None = None
    unit_shares: dict[LotStatus, Decimal] = {}
    if current_price is not None:
        current_value = units_left * current_price
        unrealized_gain = current_value - invested
        if units_left > 0:
            unit_shares = {
                status: sum((f.lot.units_left for f in ordered if f.status == status), ZERO)
                / units_left
                for status in STATUS_ORDER
            }

    return StockSummary(
        lots=ordered,
        units_left=units_left,
        invested=invested,
        average_price=invested / units_left if units_left > 0 else None,
        current_value=current_value,
        unrealized_gain=unrealized_gain,
        unrealized_pct=(
            unrealized_gain / invested if unrealized_gain is not None and invested > 0 else None
        ),
        realized_gain=sum((lot.realized_gain for lot in lots), ZERO),
        green_count=sum(1 for f in ordered if f.status == LotStatus.GREEN),
        open_lot_count=len(ordered),
        unit_shares=unit_shares,
    )
