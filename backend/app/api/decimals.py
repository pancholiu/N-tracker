"""Decimal fields for request bodies: sent as JSON strings, never as JSON numbers."""

from decimal import Decimal
from typing import Annotated, Any

from pydantic import BeforeValidator, Field, WithJsonSchema

from app.models import PRICE_DIGITS, PRICE_PLACES, QUANTITY_DIGITS, QUANTITY_PLACES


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
