from __future__ import annotations

import asyncio
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import User
from ..schemas import (
    PushPublicKeyOut,
    PushSubscribeOut,
    PushSubscriptionIn,
    TelegramLinkOut,
    TelegramStatusOut,
)
from ..services.auth import get_current_user
from ..services.push import remove_subscription, save_subscription, send_push_to_user
from ..services.telegram import (
    create_link_code,
    get_bot_username,
    link_status,
    process_update,
)

router = APIRouter(prefix="/api", tags=["alerts"])


@router.get("/telegram/status", response_model=TelegramStatusOut)
async def telegram_status(
    user: User = Depends(get_current_user),
) -> TelegramStatusOut:
    username = await get_bot_username()
    status = link_status(user)
    return TelegramStatusOut(
        configured=settings.telegram_enabled,
        linked=status["linked"],
        bot_username=username,
        username=status["username"],
    )


@router.post("/telegram/link", response_model=TelegramLinkOut)
async def telegram_link(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TelegramLinkOut:
    if not settings.telegram_enabled:
        raise HTTPException(
            status_code=503,
            detail="Telegram alerts are not configured on this server.",
        )

    code, expires_at = create_link_code(db, user)
    username = await get_bot_username()
    deep_link = f"https://t.me/{username}?start={code}" if username else None
    return TelegramLinkOut(
        configured=True,
        linked=bool(user.telegram_chat_id),
        bot_username=username,
        deep_link=deep_link,
        code=code,
        expires_at=expires_at,
    )


@router.delete("/telegram/link", response_model=TelegramStatusOut)
async def telegram_unlink(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TelegramStatusOut:
    user.telegram_chat_id = None
    user.telegram_username = None
    user.telegram_link_code = None
    user.telegram_link_expires_at = None
    db.commit()
    return TelegramStatusOut(
        configured=settings.telegram_enabled,
        linked=False,
        bot_username=await get_bot_username(),
        username=None,
    )


@router.post("/telegram/webhook")
async def telegram_webhook(
    update: dict,
    secret_token: str | None = Header(
        default=None, alias="X-Telegram-Bot-Api-Secret-Token"
    ),
) -> dict[str, bool]:
    if settings.telegram_webhook_secret:
        if not secrets.compare_digest(
            secret_token or "", settings.telegram_webhook_secret
        ):
            raise HTTPException(status_code=403, detail="Invalid webhook secret.")
    await process_update(update)
    return {"ok": True}


@router.get("/push/public-key", response_model=PushPublicKeyOut)
def push_public_key() -> PushPublicKeyOut:
    if not settings.web_push_enabled:
        return PushPublicKeyOut(configured=False, public_key=None)
    return PushPublicKeyOut(
        configured=True, public_key=settings.vapid_public_key
    )


@router.post("/push/subscribe", response_model=PushSubscribeOut)
def push_subscribe(
    payload: PushSubscriptionIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PushSubscribeOut:
    if not settings.web_push_enabled:
        raise HTTPException(
            status_code=503,
            detail="Web push is not configured on this server.",
        )
    save_subscription(
        db,
        user,
        endpoint=payload.endpoint,
        p256dh=payload.keys.p256dh,
        auth=payload.keys.auth,
        user_agent=request.headers.get("user-agent"),
    )
    return PushSubscribeOut()


@router.delete("/push/subscribe", response_model=PushSubscribeOut)
def push_unsubscribe(
    endpoint: str = Query(min_length=10, max_length=1000),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PushSubscribeOut:
    remove_subscription(db, user, endpoint)
    return PushSubscribeOut()


@router.post("/push/test")
async def push_test(
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    if not settings.web_push_enabled:
        raise HTTPException(
            status_code=503,
            detail="Web push is not configured on this server.",
        )
    payload = {
        "title": "CivicLens alerts are on",
        "body": "You will get a notification when your reports change status.",
        "url": "/#alerts",
        "tag": "civiclens-test",
    }
    sent = await asyncio.to_thread(send_push_to_user, user.id, payload)
    return {"ok": sent > 0}
