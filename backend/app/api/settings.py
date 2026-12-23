"""`/settings`: the global minimum margin, as a percent ("5" means 5%)."""

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.assets import DbSession
from app.api.decimals import DecimalOut, Margin
from app.models import AppSettings

router = APIRouter(prefix="/settings", tags=["settings"])


class SettingsRead(BaseModel):
    margin_pct: DecimalOut


class SettingsUpdate(BaseModel):
    margin_pct: Margin


def get_settings_row(db: Session) -> AppSettings:
    """The migration inserts the only row, so it's always there."""
    return db.get_one(AppSettings, 1)


@router.get("")
def read_settings(db: DbSession) -> SettingsRead:
    return SettingsRead(margin_pct=get_settings_row(db).margin_pct)


@router.put("")
def update_settings(body: SettingsUpdate, db: DbSession) -> SettingsRead:
    row = get_settings_row(db)
    row.margin_pct = body.margin_pct
    db.commit()
    db.refresh(row)  # back at the column's scale: "150.00"
    return SettingsRead(margin_pct=row.margin_pct)
