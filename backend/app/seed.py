from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .constants import CATEGORIES, DEPARTMENTS
from .models import Category, Department, Report, StatusEvent


def seed_reference_data(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Department)) == 0:
        db.add_all([Department(**department) for department in DEPARTMENTS])

    if db.scalar(select(func.count()).select_from(Category)) == 0:
        db.add_all([Category(**category) for category in CATEGORIES])

    db.commit()


def seed_demo_reports(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Report)) > 0:
        return

    demo_reports = [
        {
            "id": "seed-1",
            "tracking_number": "CL-BLR-2026-4821",
            "category_id": "potholes",
            "locality": "Koramangala",
            "description": "Large pothole near Sony World signal causing slow-moving traffic.",
            "reporter_name": "Ananya R.",
            "status": "In Progress",
            "created_at": datetime(2026, 12, 4, 9, 30, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 5, 8, 15, tzinfo=timezone.utc),
            "authority_remark": "BBMP Ward 151 road maintenance crew dispatched.",
            "tagged_on_social": True,
            "submitted_to_portal": True,
        },
        {
            "id": "seed-2",
            "tracking_number": "CL-BLR-2026-3190",
            "category_id": "power",
            "locality": "Indiranagar",
            "description": "Unscheduled power cut in 12th Main since 6:30 AM.",
            "reporter_name": "Karthik M.",
            "status": "Resolved",
            "created_at": datetime(2026, 12, 3, 6, 45, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 3, 11, 20, tzinfo=timezone.utc),
            "authority_remark": "Feeder line restored by BESCOM East division.",
            "tagged_on_social": True,
            "submitted_to_portal": True,
        },
        {
            "id": "seed-3",
            "tracking_number": "CL-BLR-2026-7742",
            "category_id": "water",
            "locality": "Whitefield",
            "description": "Cauvery water supply pressure very low for the past 2 days.",
            "reporter_name": "Priya S.",
            "status": "Acknowledged",
            "created_at": datetime(2026, 12, 5, 7, 10, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 5, 9, 0, tzinfo=timezone.utc),
            "authority_remark": "Ticket logged with BWSSB Mahadevapura subdivision.",
            "tagged_on_social": False,
            "submitted_to_portal": True,
        },
    ]

    categories = {category.id: category for category in db.scalars(select(Category)).all()}

    for item in demo_reports:
        category = categories[item["category_id"]]
        report = Report(
            **{key: value for key, value in item.items() if key != "category_id"},
            category_id=category.id,
            department_id=category.department_id,
        )
        db.add(report)
        db.add(
            StatusEvent(
                report_id=report.id,
                status=report.status,
                remark=report.authority_remark,
                created_at=report.updated_at,
            )
        )

    db.commit()
