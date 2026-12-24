"""Price records and the settings row.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-17

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "price_records",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("asset_id", sa.Integer(), nullable=False),
        sa.Column("recorded_on", sa.Date(), nullable=False),
        sa.Column("price", sa.Numeric(20, 6), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_price_records"),
        sa.ForeignKeyConstraint(
            ["asset_id"], ["assets.id"], name="fk_price_records_asset_id_assets", ondelete="CASCADE"
        ),
        sa.UniqueConstraint(
            "asset_id", "recorded_on", name="uq_price_records_asset_id_recorded_on"
        ),
        sa.CheckConstraint("price > 0", name="ck_price_records_price_positive"),
    )
    settings = op.create_table(
        "settings",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("margin_pct", sa.Numeric(6, 2), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_settings"),
        sa.CheckConstraint("id = 1", name="ck_settings_single_row"),
        sa.CheckConstraint(
            "margin_pct >= 0 AND margin_pct <= 1000", name="ck_settings_margin_range"
        ),
    )
    op.bulk_insert(settings, [{"id": 1, "margin_pct": 5}])


def downgrade() -> None:
    op.drop_table("settings")
    op.drop_table("price_records")
