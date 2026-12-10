from __future__ import annotations

import base64
import json
import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..models import PushSubscription, User

logger = logging.getLogger("civiclens.push")


def _private_key_pem() -> str | None:
    if not settings.vapid_private_key_b64:
        return None
    try:
        return base64.b64decode(settings.vapid_private_key_b64.strip()).decode("utf-8")
    except (ValueError, UnicodeDecodeError):
        logger.error("VAPID_PRIVATE_KEY_B64 is not valid base64")
        return None


def save_subscription(
    db: Session,
    user: User,
    *,
    endpoint: str,
    p256dh: str,
    auth: str,
    user_agent: str | None,
) -> PushSubscription:
    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == endpoint)
    )
    if existing is None:
        existing = PushSubscription(
            user_id=user.id,
            endpoint=endpoint,
            p256dh=p256dh,
            auth=auth,
            user_agent=(user_agent or "")[:300] or None,
            created_at=datetime.now(timezone.utc),
        )
        db.add(existing)
    else:
        existing.user_id = user.id
        existing.p256dh = p256dh
        existing.auth = auth
        existing.user_agent = (user_agent or "")[:300] or None
    db.commit()
    db.refresh(existing)
    return existing


def remove_subscription(db: Session, user: User, endpoint: str) -> bool:
    existing = db.scalar(
        select(PushSubscription).where(
            PushSubscription.endpoint == endpoint,
            PushSubscription.user_id == user.id,
        )
    )
    if existing is None:
        return False
    db.delete(existing)
    db.commit()
    return True


def send_push_to_user(user_id: str, payload: dict) -> int:
    """Send a web-push message to every device registered by a user."""
    if not settings.web_push_enabled:
        return 0

    private_key = _private_key_pem()
    if not private_key:
        return 0

    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        logger.warning("pywebpush is not installed; skipping web push")
        return 0

    sent = 0
    with SessionLocal() as db:
        subscriptions = db.scalars(
            select(PushSubscription).where(PushSubscription.user_id == user_id)
        ).all()
        for subscription in subscriptions:
            try:
                webpush(
                    subscription_info={
                        "endpoint": subscription.endpoint,
                        "keys": {
                            "p256dh": subscription.p256dh,
                            "auth": subscription.auth,
                        },
                    },
                    data=json.dumps(payload),
                    vapid_private_key=private_key,
                    vapid_claims={"sub": settings.vapid_subject},
                    ttl=86_400,
                    timeout=10,
                )
                sent += 1
            except WebPushException as exc:
                status = getattr(exc.response, "status_code", None)
                if status in {404, 410}:
                    db.delete(subscription)
                    db.commit()
                else:
                    logger.warning("Web push failed (%s): %s", status, exc)
            except Exception:
                logger.exception("Unexpected web push failure")
    return sent
