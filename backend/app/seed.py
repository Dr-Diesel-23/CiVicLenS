from __future__ import annotations

from datetime import datetime, timezone
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .constants import CATEGORIES, DEPARTMENTS
from .models import Category, Department, Report, StatusEvent, User


def seed_reference_data(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Department)) == 0:
        db.add_all([Department(**department) for department in DEPARTMENTS])

    # Upsert categories so a new category (for example waterlogging) reaches
    # an existing local database even when the table already has rows.
    existing = {
        category.id: category for category in db.scalars(select(Category)).all()
    }
    for data in CATEGORIES:
        category = existing.get(data["id"])
        if category is None:
            db.add(Category(**data))
        else:
            category.label = data["label"]
            category.icon = data["icon"]
            category.placeholder = data["placeholder"]
            category.department_id = data["department_id"]

    # Seed the demo citizen account used in this README's walkthrough.
    demo_phone = "9876501111"
    if not db.scalar(select(User).where(User.phone == demo_phone)):
        db.add(
            User(
                id=uuid.uuid4().hex,
                name="Demo Citizen",
                phone=demo_phone,
                role="citizen",
            )
        )
    db.commit()


def seed_demo_reports(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Report)) > 0:
        return

    demo_user = db.scalar(select(User).where(User.phone == "9876501111"))

    demo_reports = [
        {
            "tracking_number": "CL-BLR-2026-4821",
            "category_id": "potholes",
            "locality": "Koramangala",
            "address": "41, Mahayogi Vemana Road, Koramangala 4th Block, Bengaluru, Karnataka 560034, India",
            "description": "Large pothole near Sony World signal causing slow-moving traffic.",
            "reporter_name": "Demo Citizen",
            "user_id": demo_user.id if demo_user else None,
            "status": "In Progress",
            "created_at": datetime(2026, 12, 4, 9, 30, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 5, 8, 15, tzinfo=timezone.utc),
            "authority_remark": "BBMP Ward 151 road maintenance crew dispatched.",
            "latitude": 12.9352,
            "longitude": 77.6245,
            "tagged_on_social": False,
            "submitted_to_portal": False,
        },
        {
            "tracking_number": "CL-BLR-2026-8260",
            "category_id": "potholes",
            "locality": "Banashankari",
            "address": "Kumaraswamy Layout, Banashankari 3rd Stage, Bengaluru, Karnataka 560085, India",
            "description": "Deep pothole near Jayanagar 4th block, dangerous for two-wheelers and school children.",
            "reporter_name": "Demo Citizen",
            "user_id": demo_user.id if demo_user else None,
            "status": "Acknowledged",
            "created_at": datetime(2026, 12, 5, 10, 54, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 5, 10, 54, tzinfo=timezone.utc),
            "authority_remark": "BBMP crew scheduled for tomorrow morning.",
            "latitude": 12.9179,
            "longitude": 77.5130,
            "tagged_on_social": False,
            "submitted_to_portal": False,
        },
        {
            "tracking_number": "CL-BLR-2026-7742",
            "category_id": "water",
            "locality": "Whitefield",
            "address": "EPIP Zone, Whitefield, Bengaluru, Karnataka 560066, India",
            "description": "Cauvery water supply pressure very low for the past 2 days.",
            "reporter_name": "Priya S.",
            "status": "Acknowledged",
            "created_at": datetime(2026, 12, 5, 7, 10, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 12, 5, 9, 0, tzinfo=timezone.utc),
            "authority_remark": "Ticket logged with BWSSB Mahadevapura subdivision.",
            "tagged_on_social": False,
            "submitted_to_portal": False,
        },
    ]

    categories = {category.id: category for category in db.scalars(select(Category)).all()}

    from .services.wards import ward_for_point

    for item in demo_reports:
        category = categories[item["category_id"]]
        fields = {key: value for key, value in item.items() if key != "category_id"}
        # Fill ward details from the bundled polygons so seeded reports match
        # the pin-to-ward lookup used for new reports.
        if fields.get("latitude") is not None and fields.get("longitude") is not None:
            match = ward_for_point(fields["latitude"], fields["longitude"])
            if match is not None:
                fields["ward_no"] = match.ward.ward_no
                fields["ward_name"] = match.ward.ward_name
        report = Report(
            id=uuid.uuid4().hex,
            **fields,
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
