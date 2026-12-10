from __future__ import annotations

import asyncio
import logging

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from ..database import SessionLocal
from ..models import Category, Report
from .push import send_push_to_user
from .telegram import send_message

logger = logging.getLogger("civiclens.notifications")


def _status_message(report: Report, status: str, remark: str) -> str:
    lines = [
        f"CivicLens update · {report.tracking_number}",
        f"{report.category.label} in {report.locality}",
        f"Status: {status}",
    ]
    if remark:
        lines.append(remark)
    return "\n".join(lines)


async def notify_report_status(report_id: str, status: str, remark: str) -> None:
    """Fan out a status change to Telegram and web push (best effort)."""
    try:
        with SessionLocal() as db:
            report = db.scalar(
                select(Report)
                .options(
                    joinedload(Report.category),
                    joinedload(Report.owner),
                )
                .where(Report.id == report_id)
            )
            if report is None or report.owner is None:
                return

            text = _status_message(report, status, remark)
            chat_id = report.owner.telegram_chat_id
            owner_id = report.owner.id
            tracking = report.tracking_number

        if chat_id:
            try:
                await send_message(chat_id, text)
            except Exception:
                logger.exception("Telegram status notification failed")

        try:
            payload = {
                "title": f"CivicLens · {tracking}",
                "body": f"{status}. {remark}".strip(),
                "url": f"/#report={tracking}",
                "tag": report_id,
            }
            await asyncio.to_thread(send_push_to_user, owner_id, payload)
        except Exception:
            logger.exception("Web push status notification failed")
    except Exception:
        logger.exception("Status notification task failed")
