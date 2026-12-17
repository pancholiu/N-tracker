"""ORM models. Each model's table is created by a hand-written Alembic migration."""

import enum
from datetime import date
from decimal import Decimal

from sqlalchemy import CheckConstraint, Enum, ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

# Fixed scales: values come back from the database with a predictable number of decimals.
QUANTITY_DIGITS, QUANTITY_PLACES = 20, 8
PRICE_DIGITS, PRICE_PLACES = 20, 6


class Currency(enum.StrEnum):
    CAD = "CAD"
    CLP = "CLP"
    COP = "COP"
    MXN = "MXN"
    USD = "USD"


class Exchange(enum.StrEnum):
    """Stock exchanges. Adding one takes a migration (`ALTER TYPE exchange ADD VALUE ...`)."""

    NYSE = "NYSE"
    NASDAQ = "NASDAQ"
    TSX = "TSX"  # Toronto
    BCS = "BCS"  # Santiago
    BVC = "BVC"  # Colombia
    BMV = "BMV"  # Mexico


class Asset(Base):
    """A stock, identified by its symbol on one exchange."""

    __tablename__ = "assets"
    __table_args__ = (UniqueConstraint("symbol", "exchange", name="uq_assets_symbol_exchange"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    symbol: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(100))
    exchange: Mapped[Exchange] = mapped_column(Enum(Exchange, name="exchange"))
    currency: Mapped[Currency] = mapped_column(Enum(Currency, name="currency"))


class Lot(Base):
    """One purchase of an asset. Deleted by the database when its asset is deleted."""

    __tablename__ = "lots"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("price > 0", name="price_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("assets.id", ondelete="CASCADE"), index=True)
    purchased_on: Mapped[date]
    quantity: Mapped[Decimal] = mapped_column(Numeric(QUANTITY_DIGITS, QUANTITY_PLACES))
    price: Mapped[Decimal] = mapped_column(Numeric(PRICE_DIGITS, PRICE_PLACES))
