"""Sale rules: what's left in a lot after its sales, and the gain each sale realized.

Units left are always computed from the sales, never stored, so deleting a sale gives
its units back to the lot. Same conventions as lots.py: `Decimal`s, never rounded.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from app.domain.lots import ZERO


@dataclass(frozen=True)
class SaleInput:
    """The values of one sale that the rules need. `price` is the sale price per unit."""

    quantity: Decimal
    price: Decimal


def units_left(purchased: Decimal, sales: Iterable[SaleInput]) -> Decimal:
    return purchased - sum((s.quantity for s in sales), ZERO)


def sale_gain(purchase_price: Decimal, sale: SaleInput) -> Decimal:
    """Units sold × (sale price − purchase price). Negative when sold at a loss."""
    return sale.quantity * (sale.price - purchase_price)


def realized_gain(purchase_price: Decimal, sales: Iterable[SaleInput]) -> Decimal:
    """What all of a lot's sales gained together."""
    return sum((sale_gain(purchase_price, s) for s in sales), ZERO)
