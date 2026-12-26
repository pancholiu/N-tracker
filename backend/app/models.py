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
MARGIN_DIGITS, MARGIN_PLACES = 6, 2  # a percent: 5.00 means 5%
MAX_MARGIN_PCT = 1000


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


class Sale(Base):
    """Units sold from one lot. Deleted by the database when its lot is deleted.

    A lot's sales never add up to more than its quantity. A CHECK can't see other rows,
    so POST /lots/{id}/sales enforces it while holding a lock on the lot.
    """

    __tablename__ = "sales"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("price > 0", name="price_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("lots.id", ondelete="CASCADE"), index=True)
    sold_on: Mapped[date]
    quantity: Mapped[Decimal] = mapped_column(Numeric(QUANTITY_DIGITS, QUANTITY_PLACES))
    price: Mapped[Decimal] = mapped_column(Numeric(PRICE_DIGITS, PRICE_PLACES))


class PriceRecord(Base):
    """An asset's price on one day. The newest one is the asset's current price.

    One per asset per day: logging another price on the same day replaces it (upsert on
    the unique constraint). Deleted by the database when its asset is deleted.
    """

    __tablename__ = "price_records"
    __table_args__ = (
        # Its index (asset_id first) also serves "latest price per asset" lookups.
        UniqueConstraint("asset_id", "recorded_on", name="uq_price_records_asset_id_recorded_on"),
        CheckConstraint("price > 0", name="price_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("assets.id", ondelete="CASCADE"))
    recorded_on: Mapped[date]
    price: Mapped[Decimal] = mapped_column(Numeric(PRICE_DIGITS, PRICE_PLACES))


class AppSettings(Base):
    """App-wide settings: exactly one row, id 1, inserted by the migration."""

    __tablename__ = "settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="single_row"),
        CheckConstraint(f"margin_pct >= 0 AND margin_pct <= {MAX_MARGIN_PCT}", name="margin_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    margin_pct: Mapped[Decimal] = mapped_column(Numeric(MARGIN_DIGITS, MARGIN_PLACES))
