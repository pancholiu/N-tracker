"""Decimal fields: sent as JSON strings, never as JSON numbers, in requests and responses."""

from decimal import Decimal
from typing import Annotated, Any

from pydantic import BeforeValidator, Field, PlainSerializer, WithJsonSchema

from app.models import (
    MARGIN_DIGITS,
    MARGIN_PLACES,
    MAX_MARGIN_PCT,
    PRICE_DIGITS,
    PRICE_PLACES,
    QUANTITY_DIGITS,
    QUANTITY_PLACES,
)


def require_string(value: Any) -> Any:
    """Runs before Pydantic parses the decimal; rejects anything but a string (422).

    By default Pydantic accepts both `"10.5"` and `10.5` for a Decimal. A JSON number
    may already have passed through a float on the client, so numbers (ints and bools
    included) are rejected: the API takes decimals as strings, with no exceptions.
    """
    if not isinstance(value, str):
        raise ValueError('must be a string, e.g. "10.50", not a JSON number')
    return value


# Documented as a plain string in the request schema, so the generated TS types say `string`.
_AS_STRING = WithJsonSchema({"type": "string", "examples": ["10.50"]}, mode="validation")

# Each is a Decimal > 0 that fits its column's NUMERIC(digits, places).
Quantity = Annotated[
    Decimal,
    BeforeValidator(require_string),
    Field(gt=0, max_digits=QUANTITY_DIGITS, decimal_places=QUANTITY_PLACES),
    _AS_STRING,
]
Price = Annotated[
    Decimal,
    BeforeValidator(require_string),
    Field(gt=0, max_digits=PRICE_DIGITS, decimal_places=PRICE_PLACES),
    _AS_STRING,
]
# A percent, 0 to MAX_MARGIN_PCT: "5" means 5%.
Margin = Annotated[
    Decimal,
    BeforeValidator(require_string),
    Field(ge=0, le=MAX_MARGIN_PCT, max_digits=MARGIN_DIGITS, decimal_places=MARGIN_PLACES),
    _AS_STRING,
]

# For computed figures in responses. Pydantic writes str(Decimal), which can come out
# as "0E-14" or "1E+2"; this writes the same value in plain notation ("0.00000000000000").
DecimalOut = Annotated[Decimal, PlainSerializer(lambda d: format(d, "f"), return_type=str)]


def to_percent(ratio: Decimal | None) -> Decimal | None:
    """domain/ works in ratios (0.05); the API speaks percents (5)."""
    return None if ratio is None else ratio * 100
