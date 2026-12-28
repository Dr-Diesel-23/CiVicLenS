from __future__ import annotations

from ..models import Report, User
from ..schemas import ReportOut


def mask_name(raw: str | None) -> str:
    """Shorten a reporter name for anyone who is not the owner or an authority."""
    cleaned = " ".join((raw or "").split())
    if not cleaned:
        return "Bengaluru Citizen"

    parts = cleaned.split(" ")
    if len(parts) == 1:
        return parts[0]

    last = parts[-1]
    initial = last[0].upper() if last else ""
    return f"{parts[0]} {initial}." if initial else parts[0]


def serialize_report(report: Report, viewer: User | None) -> ReportOut:
    out = ReportOut.model_validate(report)
    if viewer is not None and (
        viewer.id == report.user_id or viewer.role in {"authority", "admin"}
    ):
        return out
    return out.model_copy(update={"reporter_name": mask_name(out.reporter_name)})
