"""Assets and lots.

Revision ID: 0001
Revises:
Create Date: 2026-12-16

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CURRENCIES = ("CAD", "CLP", "COP", "MXN", "USD")
EXCHANGES = ("NYSE", "NASDAQ", "TSX", "BCS", "BVC", "BMV")


def upgrade() -> None:
    op.create_table(
        "assets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("symbol", sa.String(20), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("exchange", sa.Enum(*EXCHANGES, name="exchange"), nullable=False),
        sa.Column("currency", sa.Enum(*CURRENCIES, name="currency"), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_assets"),
        sa.UniqueConstraint("symbol", "exchange", name="uq_assets_symbol_exchange"),
    )
    op.create_table(
        "lots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("asset_id", sa.Integer(), nullable=False),
        sa.Column("purchased_on", sa.Date(), nullable=False),
        sa.Column("quantity", sa.Numeric(20, 8), nullable=False),
        sa.Column("price", sa.Numeric(20, 6), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_lots"),
        sa.ForeignKeyConstraint(
            ["asset_id"], ["assets.id"], name="fk_lots_asset_id_assets", ondelete="CASCADE"
        ),
        sa.CheckConstraint("quantity > 0", name="ck_lots_quantity_positive"),
        sa.CheckConstraint("price > 0", name="ck_lots_price_positive"),
    )
    op.create_index("ix_lots_asset_id", "lots", ["asset_id"])


def downgrade() -> None:
    op.drop_table("lots")
    op.drop_table("assets")
    op.execute("DROP TYPE currency")
    op.execute("DROP TYPE exchange")
