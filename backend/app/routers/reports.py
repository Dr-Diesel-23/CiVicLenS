from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from ..constants import REMARK_BY_STATUS, STATUSES, next_status
from ..config import settings
from ..database import get_db
from ..models import Category, Report, StatusEvent, User
from ..schemas import (
    ActionUpdate,
    CreateReportResponse,
    ReportList,
    ReportOut,
    StatusUpdate,
)
from ..services.auth import get_authority_user, get_optional_user
from ..services.geo import haversine_meters
from ..services.notifications import notify_report_status
from ..services.privacy import serialize_report
from ..services.storage import delete_report_image, save_report_image
from ..services.wards import ward_by_name, ward_by_number
from ..services.email_dispatch import build_gmail_compose_url, send_complaint_email

router = APIRouter(prefix="/api/reports", tags=["reports"])

DUPLICATE_RADIUS_METERS = 250
DUPLICATE_WINDOW_DAYS = 30


def _report_query():
    return select(Report).options(
        joinedload(Report.category).joinedload(Category.department),
        joinedload(Report.department),
    )


def _get_report(db: Session, report_id: str) -> Report:
    report = db.scalar(_report_query().where(Report.id == report_id))
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    return report


def _as_aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _generate_tracking_number(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    for _ in range(25):
        import secrets

        candidate = f"CL-BLR-{year}-{secrets.randbelow(9000) + 1000}"
        exists = db.scalar(select(Report.id).where(Report.tracking_number == candidate))
        if not exists:
            return candidate
    raise HTTPException(
        status_code=500, detail="Could not allocate a tracking number. Try again."
    )


def _find_duplicate(
    db: Session,
    *,
    category_id: str,
    latitude: float | None,
    longitude: float | None,
) -> Report | None:
    if latitude is None or longitude is None:
        return None

    cutoff = datetime.now(timezone.utc) - timedelta(days=DUPLICATE_WINDOW_DAYS)
    candidates = db.scalars(
        _report_query()
        .where(
            Report.category_id == category_id,
            Report.status != "Resolved",
            Report.latitude.is_not(None),
            Report.longitude.is_not(None),
        )
        .order_by(Report.created_at.desc())
        .limit(100)
    ).all()

    for candidate in candidates:
        if _as_aware(candidate.created_at) < cutoff:
            continue
        distance = haversine_meters(
            latitude,
            longitude,
            float(candidate.latitude),
            float(candidate.longitude),
        )
        if distance <= DUPLICATE_RADIUS_METERS:
            return candidate
    return None


@router.get("", response_model=ReportList)
def list_reports(
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    mine: bool = Query(default=False),
    department_id: str | None = Query(default=None),
    overdue: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> ReportList:
    if mine and user is None:
        raise HTTPException(status_code=401, detail="Sign in to see your reports.")

    query = _report_query()

    if mine and user is not None:
        query = query.where(Report.user_id == user.id)

    if department_id:
        query = query.where(Report.department_id == department_id)

    if status:
        if status not in STATUSES:
            raise HTTPException(status_code=400, detail=f"Unknown status: {status}")
        query = query.where(Report.status == status)

    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(
                Report.tracking_number.ilike(pattern),
                Report.locality.ilike(pattern),
                Report.ward_name.ilike(pattern),
                Report.address.ilike(pattern),
                Report.description.ilike(pattern),
            )
        )

    total = len(db.scalars(query).all())
    items = db.scalars(
        query.order_by(Report.created_at.desc()).offset(offset).limit(limit)
    ).all()
    result = [serialize_report(report, user) for report in items]

    if overdue:
        result = [report for report in result if report.is_overdue]
        total = len(result)

    return ReportList(items=result, total=total)


@router.post("", response_model=CreateReportResponse, status_code=201)
async def create_report(
    category_id: str = Form(...),
    locality: str = Form(..., min_length=2, max_length=120),
    address: str | None = Form(default=None, max_length=400),
    description: str = Form(..., min_length=5, max_length=4000),
    reporter_name: str = Form(default=""),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    ward_no: int | None = Form(default=None),
    ward_name: str | None = Form(default=None, max_length=120),
    ai_category: str | None = Form(default=None),
    ai_confidence: float | None = Form(default=None),
    ai_summary: str | None = Form(default=None),
    image: UploadFile | None = File(default=None),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> CreateReportResponse:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=400, detail=f"Unknown category: {category_id}")

    if latitude is not None and not -90 <= latitude <= 90:
        raise HTTPException(status_code=400, detail="Latitude out of range.")
    if longitude is not None and not -180 <= longitude <= 180:
        raise HTTPException(status_code=400, detail="Longitude out of range.")

    # The ward is resolved from the bundled BBMP polygons on the client; accept
    # only real wards and keep the canonical number/name from the dataset.
    resolved_ward = None
    if ward_no is not None:
        resolved_ward = ward_by_number(ward_no)
        if resolved_ward is None:
            raise HTTPException(
                status_code=400, detail=f"Unknown BBMP ward number: {ward_no}"
            )
    elif ward_name and ward_name.strip():
        resolved_ward = ward_by_name(ward_name.strip())

    image_url = None
    image_sha256 = None
    if image is not None:
        image_url, image_sha256 = await save_report_image(image)

    possible_duplicate = _find_duplicate(
        db,
        category_id=category.id,
        latitude=latitude,
        longitude=longitude,
    )

    report = Report(
        id=__import__("uuid").uuid4().hex,
        tracking_number=_generate_tracking_number(db),
        user_id=user.id if user else None,
        category_id=category.id,
        department_id=category.department_id,
        locality=locality.strip(),
        ward_no=resolved_ward.ward_no if resolved_ward else None,
        ward_name=resolved_ward.ward_name if resolved_ward else None,
        address=(address.strip()[:400] if address and address.strip() else None),
        description=description.strip(),
        reporter_name=reporter_name.strip()
        or (user.name if user else "")
        or "Bengaluru Citizen",
        status="Submitted",
        latitude=latitude,
        longitude=longitude,
        image_url=image_url,
        image_sha256=image_sha256,
        ai_category=ai_category,
        ai_confidence=ai_confidence,
        ai_summary=ai_summary,
        authority_remark=REMARK_BY_STATUS["Submitted"],
    )
    db.add(report)
    db.flush()

    db.add(
        StatusEvent(
            report_id=report.id,
            status="Submitted",
            remark=REMARK_BY_STATUS["Submitted"],
        )
    )

    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_report_image(image_url)
        raise

    report = _get_report(db, report.id)
    return CreateReportResponse(
        report=serialize_report(report, user),
        possible_duplicate=(
            serialize_report(possible_duplicate, user)
            if possible_duplicate is not None
            else None
        ),
    )


@router.get("/{report_id}", response_model=ReportOut)
def get_report(
    report_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ReportOut:
    return serialize_report(_get_report(db, report_id), user)


@router.patch("/{report_id}/status", response_model=ReportOut)
async def update_status(
    report_id: str,
    payload: StatusUpdate,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_authority_user),
    db: Session = Depends(get_db),
) -> ReportOut:
    report = _get_report(db, report_id)

    if user.department_id and report.department_id != user.department_id:
        raise HTTPException(
            status_code=403,
            detail="This report belongs to another department.",
        )

    target = payload.status or next_status(report.status)
    if target not in STATUSES:
        raise HTTPException(status_code=400, detail=f"Unknown status: {target}")

    remark = payload.remark or REMARK_BY_STATUS[target].format(
        authority=report.department.short_name
    )

    report.status = target
    report.authority_remark = remark
    report.updated_at = datetime.now(timezone.utc)
    db.add(StatusEvent(report_id=report.id, status=target, remark=remark))
    db.commit()

    background_tasks.add_task(
        notify_report_status, report.id, target, remark
    )

    return serialize_report(_get_report(db, report.id), user)


@router.patch("/{report_id}/actions", response_model=ReportOut)
def update_actions(
    report_id: str,
    payload: ActionUpdate,
    db: Session = Depends(get_db),
) -> ReportOut:
    report = _get_report(db, report_id)

    if payload.tagged_on_social is not None:
        report.tagged_on_social = payload.tagged_on_social
    if payload.submitted_to_portal is not None:
        report.submitted_to_portal = payload.submitted_to_portal
    report.updated_at = datetime.now(timezone.utc)

    db.commit()
    return serialize_report(_get_report(db, report.id), None)


@router.post("/{report_id}/dispatch-email", response_model=dict)
def dispatch_email(
    report_id: str,
    db: Session = Depends(get_db),
) -> dict:
    """Manually dispatch the complaint email for a report.

    Dormant unless SMTP credentials and a department grievance address are
    configured. Returns whether the email was sent and why not if not. When
    SMTP is missing, a Gmail compose URL is returned so the citizen can
    review the pre-filled complaint in Gmail and send it themselves.
    """
    report = _get_report(db, report_id)

    if not settings.email_enabled:
        return {
            "sent": False,
            "reason": "email_not_configured",
            "detail": "SMTP credentials are not set in backend/.env.",
            "compose_url": build_gmail_compose_url(report),
        }

    to = settings.department_grievance_emails.get(report.department_id)
    if not to:
        return {
            "sent": False,
            "reason": "no_department_email",
            "detail": f"No grievance email configured for {report.department_id}.",
        }

    if report.email_sent:
        return {
            "sent": False,
            "reason": "already_sent",
            "detail": f"Email already sent at {report.email_sent_at.isoformat() if report.email_sent_at else 'unknown'}.",
        }

    ok = send_complaint_email(report)
    if ok:
        report.email_sent = True
        report.email_sent_at = datetime.now(timezone.utc)
        db.commit()
        return {
            "sent": True,
            "reason": "sent",
            "detail": f"Complaint email sent to {to}.",
        }

    return {
        "sent": False,
        "reason": "send_failed",
        "detail": "SMTP send failed. Check the API logs.",
    }
