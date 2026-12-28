from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete as sa_delete
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from ..constants import STATUSES
from ..database import get_db
from ..models import Category, Department, PushSubscription, Report, User
from ..schemas import DepartmentOut, ReportList
from ..services.auth import get_admin_user
from ..services.privacy import serialize_report
from ..services.storage import delete_report_image

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminStats(BaseModel):
    reports: int
    reports_by_status: dict[str, int]
    reports_by_department: dict[str, int]
    reports_emailed: int
    users: int
    users_by_role: dict[str, int]
    departments: int
    categories: int


class BulkDeleteIn(BaseModel):
    """Delete a selection of reports, a status bucket, or everything."""

    ids: list[str] = Field(default_factory=list, max_length=500)
    scope: Literal["selected", "status", "all"] = "selected"
    status: str | None = None
    confirm: bool = False


class BulkDeleteOut(BaseModel):
    deleted: int
    images_removed: int


class DeleteReportOut(BaseModel):
    deleted: str
    tracking_number: str
    image_removed: bool


class AdminUserOut(BaseModel):
    id: str
    name: str
    phone: str
    role: str
    department: DepartmentOut | None = None
    created_at: datetime
    report_count: int = 0


class AdminUserList(BaseModel):
    items: list[AdminUserOut]
    total: int


class AdminUserDeleteOut(BaseModel):
    deleted: str
    reports_unlinked: int


def _delete_reports(db: Session, reports: list[Report]) -> tuple[int, int]:
    """Delete reports and their uploaded photos, returning (deleted, images)."""
    images_removed = 0
    deleted = 0
    for report in reports:
        image_url = report.image_url
        db.delete(report)
        deleted += 1
        if image_url:
            # Remove the file only after the database delete commits.
            report._pending_image_delete = image_url  # type: ignore[attr-defined]
    db.commit()
    for report in reports:
        image_url = getattr(report, "_pending_image_delete", None)
        if image_url:
            delete_report_image(image_url)
            images_removed += 1
    return deleted, images_removed


def _report_query():
    return select(Report).options(
        joinedload(Report.category).joinedload(Category.department),
        joinedload(Report.department),
    )


@router.get("/stats", response_model=AdminStats)
def admin_stats(
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminStats:
    by_status = {status: 0 for status in STATUSES}
    for status, count in db.execute(
        select(Report.status, func.count()).group_by(Report.status)
    ).all():
        by_status[status] = count

    by_department = {
        dept_id: count
        for dept_id, count in db.execute(
            select(Report.department_id, func.count()).group_by(Report.department_id)
        ).all()
    }

    users_by_role = {"citizen": 0, "authority": 0, "admin": 0}
    for role, count in db.execute(
        select(User.role, func.count()).group_by(User.role)
    ).all():
        users_by_role[role] = count

    return AdminStats(
        reports=sum(by_status.values()),
        reports_by_status=by_status,
        reports_by_department=by_department,
        reports_emailed=db.scalar(
            select(func.count()).select_from(Report).where(Report.email_sent.is_(True))
        )
        or 0,
        users=sum(users_by_role.values()),
        users_by_role=users_by_role,
        departments=db.scalar(select(func.count()).select_from(Department)) or 0,
        categories=db.scalar(select(func.count()).select_from(Category)) or 0,
    )


@router.get("/reports", response_model=ReportList)
def admin_list_reports(
    admin: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None),
    department_id: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    emailed: bool | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> ReportList:
    query = _report_query()
    if status:
        if status not in STATUSES:
            raise HTTPException(status_code=400, detail=f"Unknown status: {status}")
        query = query.where(Report.status == status)
    if department_id:
        query = query.where(Report.department_id == department_id)
    if emailed is not None:
        query = query.where(Report.email_sent.is_(emailed))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(
                Report.tracking_number.ilike(pattern),
                Report.locality.ilike(pattern),
                Report.ward_name.ilike(pattern),
                Report.address.ilike(pattern),
                Report.description.ilike(pattern),
                Report.reporter_name.ilike(pattern),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Report.created_at.desc()).offset(offset).limit(limit)
    ).all()
    return ReportList(items=[serialize_report(item, admin) for item in items], total=total)


@router.delete("/reports/{report_id}", response_model=DeleteReportOut)
def admin_delete_report(
    report_id: str,
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> DeleteReportOut:
    report = db.scalar(_report_query().where(Report.id == report_id))
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    tracking = report.tracking_number
    image_url = report.image_url
    db.delete(report)
    db.commit()
    image_removed = False
    if image_url:
        delete_report_image(image_url)
        image_removed = True
    return DeleteReportOut(
        deleted=report_id, tracking_number=tracking, image_removed=image_removed
    )


@router.post("/reports/bulk-delete", response_model=BulkDeleteOut)
def admin_bulk_delete_reports(
    payload: BulkDeleteIn,
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> BulkDeleteOut:
    query = _report_query()

    if payload.scope == "selected":
        if not payload.ids:
            raise HTTPException(status_code=400, detail="Choose at least one report.")
        query = query.where(Report.id.in_(payload.ids))
    elif payload.scope == "status":
        if payload.status not in STATUSES:
            raise HTTPException(
                status_code=400, detail="Choose a valid status to delete."
            )
        if not payload.confirm:
            raise HTTPException(
                status_code=400,
                detail="Confirm the mass delete by setting confirm=true.",
            )
        query = query.where(Report.status == payload.status)
    else:  # scope == "all"
        if not payload.confirm:
            raise HTTPException(
                status_code=400,
                detail="Confirm deleting every report by setting confirm=true.",
            )

    reports = list(db.scalars(query).all())
    if not reports:
        return BulkDeleteOut(deleted=0, images_removed=0)
    deleted, images_removed = _delete_reports(db, reports)
    return BulkDeleteOut(deleted=deleted, images_removed=images_removed)


@router.get("/users", response_model=AdminUserList)
def admin_list_users(
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    role: str | None = Query(default=None),
) -> AdminUserList:
    query = select(User).options(joinedload(User.department))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(User.name.ilike(pattern), User.phone.ilike(pattern))
        )
    if role:
        query = query.where(User.role == role)
    users = list(db.scalars(query.order_by(User.created_at.desc())).all())

    counts = dict(
        db.execute(
            select(Report.user_id, func.count())
            .where(Report.user_id.is_not(None))
            .group_by(Report.user_id)
        ).all()
    )
    items = [
        AdminUserOut(
            id=user.id,
            name=user.name,
            phone=user.phone,
            role=user.role,
            department=(
                DepartmentOut.model_validate(user.department)
                if user.department
                else None
            ),
            created_at=user.created_at,
            report_count=counts.get(user.id, 0),
        )
        for user in users
    ]
    return AdminUserList(items=items, total=len(items))


@router.delete("/users/{user_id}", response_model=AdminUserDeleteOut)
def admin_delete_user(
    user_id: str,
    admin: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminUserDeleteOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin.id:
        raise HTTPException(
            status_code=400, detail="You cannot delete your own admin account."
        )
    if user.role == "admin":
        raise HTTPException(
            status_code=400, detail="Admin accounts cannot be deleted from here."
        )

    db.execute(
        sa_delete(PushSubscription).where(PushSubscription.user_id == user.id)
    )
    unlinked = (
        db.execute(
            Report.__table__.update()
            .where(Report.user_id == user.id)
            .values(user_id=None)
        ).rowcount
        or 0
    )
    db.delete(user)
    db.commit()
    return AdminUserDeleteOut(deleted=user_id, reports_unlinked=unlinked)
