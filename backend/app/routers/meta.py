from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..constants import LOCALITIES, STATUSES
from ..config import settings
from ..database import get_db
from ..models import Category, Department
from ..schemas import IntegrationsOut, MetaOut

router = APIRouter(prefix="/api/meta", tags=["meta"])


@router.get("", response_model=MetaOut)
def get_meta(db: Session = Depends(get_db)) -> MetaOut:
    departments = db.scalars(select(Department).order_by(Department.id)).all()
    categories = db.scalars(
        select(Category).options(joinedload(Category.department)).order_by(Category.id)
    ).all()
    return MetaOut(
        departments=list(departments),
        categories=list(categories),
        localities=LOCALITIES,
        statuses=STATUSES,
        integrations=IntegrationsOut(
            reverse_geocoding=settings.nominatim_enabled,
            ward_lookup=settings.wards_enabled,
            telegram=settings.telegram_enabled,
            web_push=settings.web_push_enabled,
            x_posting=settings.x_enabled,
            email_dispatch=settings.email_enabled,
        ),
    )
