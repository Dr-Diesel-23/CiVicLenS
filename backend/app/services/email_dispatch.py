"""Compose and send a complaint email to a department's grievance inbox.

Dormant by default: nothing is sent unless SMTP credentials and a
grievance address for the department are configured in backend/.env.
"""

from __future__ import annotations

import logging
import mimetypes
import smtplib
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import quote

from ..config import settings
from ..models import Report
from .privacy import mask_name

logger = logging.getLogger("civiclens.email_dispatch")


def _attach_report_image(msg: EmailMessage, image_url: str | None) -> None:
    """Attach the sanitized report photo when it is stored locally."""
    if not image_url or not image_url.startswith("/media/reports/"):
        return
    path = settings.media_dir / "reports" / Path(image_url).name
    if not path.is_file():
        return
    data = path.read_bytes()
    if len(data) > 8 * 1024 * 1024:
        return
    mime, _ = mimetypes.guess_type(path.name)
    maintype, subtype = (mime or "application/octet-stream").split("/", 1)
    msg.add_attachment(
        data,
        maintype=maintype,
        subtype=subtype,
        filename=f"civiclens-{path.name}",
    )


def _complaint_subject(report: Report) -> str:
    return (
        f"CivicLens Complaint {report.tracking_number} · "
        f"{report.department.short_name} · {report.category.label}"
    )


def _complaint_lines(report: Report, reporter_name: str | None = None) -> list[str]:
    dept = report.department
    cat = report.category

    lines = [
        f"CivicLens Complaint · {report.tracking_number}",
        "",
        f"Department: {dept.name} ({dept.short_name})",
        f"Category: {cat.label}",
        f"Locality / Ward: {report.locality}"
        + (f" · BBMP Ward {report.ward_no} ({report.ward_name})" if report.ward_no else ""),
        f"Status: {report.status}",
        f"Reported: {report.created_at.isoformat()}",
        f"Reporter: {reporter_name or report.reporter_name or 'Bengaluru Citizen'}",
    ]
    if report.latitude is not None and report.longitude is not None:
        maps_url = (
            f"https://www.google.com/maps?q={report.latitude},{report.longitude}"
        )
        lines.append(f"Location: {report.latitude}, {report.longitude}")
        lines.append(f"Map: {maps_url}")
    if report.address:
        lines.append(f"Address: {report.address}")
    lines.append("")
    lines.append("Description:")
    lines.append(report.description)
    lines.append("")
    if report.ai_category or report.ai_confidence is not None:
        lines.append("AI classification:")
        lines.append(
            f"  Category: {report.ai_category or 'n/a'} · "
            f"Confidence: {round((report.ai_confidence or 0) * 100)}%"
        )
        if report.ai_summary:
            lines.append(f"  Summary: {report.ai_summary}")
        lines.append("")
    lines.append("This complaint was filed through CivicLens. Reply to the citizen "
                 "or update the status in the CivicLens authority console.")
    return lines


def build_complaint_email(report: Report) -> EmailMessage:
    """Build the email message for a report."""
    dept = report.department

    msg = EmailMessage()
    msg["Subject"] = _complaint_subject(report)
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from}>"
    msg["To"] = settings.department_grievance_emails.get(dept.id, "")
    msg["Reply-To"] = settings.smtp_from
    msg.set_content("\n".join(_complaint_lines(report)))
    _attach_report_image(msg, report.image_url)
    return msg


def department_email(department_id: str) -> str | None:
    """Return the configured grievance email for a department, if any."""
    return settings.department_grievance_emails.get(department_id)


def build_gmail_compose_url(report: Report) -> str | None:
    """Return a Gmail compose URL with the complaint pre-filled.

    This is the fallback when SMTP dispatch is not configured: the citizen
    reviews the draft in Gmail and presses Send from their own mailbox. The
    reporter name is masked because the dispatch endpoint is public.
    """
    to = department_email(report.department_id)
    if not to:
        return None
    subject = _complaint_subject(report)
    body = "\n".join(_complaint_lines(report, reporter_name=mask_name(report.reporter_name)))
    return (
        "https://mail.google.com/mail/?view=cm&fs=1"
        f"&to={quote(to, safe='@')}"
        f"&su={quote(subject, safe='')}"
        f"&body={quote(body, safe='')}"
    )


def send_complaint_email(report: Report) -> bool:
    """Send the complaint email for a report.

    Returns True if the email was sent, False if email dispatch is not
    configured or no grievance address exists for the department.
    """
    if not settings.email_enabled:
        logger.info("Email dispatch disabled (no SMTP credentials).")
        return False

    to = department_email(report.department_id)
    if not to:
        logger.info("No grievance email configured for department %s.", report.department_id)
        return False

    msg = build_complaint_email(report)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            server.starttls()
            server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(msg)
        logger.info("Complaint email sent for %s to %s", report.tracking_number, to)
        return True
    except Exception:
        logger.exception("Failed to send complaint email for %s", report.tracking_number)
        return False
