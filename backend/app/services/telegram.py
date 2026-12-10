from __future__ import annotations

import asyncio
import logging
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..models import User

logger = logging.getLogger("civiclens.telegram")

LINK_TTL_MINUTES = 30
_poll_offset: int | None = None
_bot_username: str | None = None


def _api_url(method: str) -> str:
    return f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}"


def _as_aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


async def _call(method: str, payload: dict | None = None) -> dict | None:
    if not settings.telegram_bot_token:
        return None
    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            response = await client.post(_api_url(method), json=payload or {})
    except httpx.HTTPError as exc:
        logger.warning("Telegram %s failed: %s", method, exc)
        return None

    if response.status_code >= 400:
        logger.warning(
            "Telegram %s returned %s: %s",
            method,
            response.status_code,
            response.text[:300],
        )
        return None
    try:
        body = response.json()
    except ValueError:
        return None
    return body.get("result") if isinstance(body, dict) else None


async def get_bot_username() -> str | None:
    global _bot_username
    if settings.telegram_bot_username:
        return settings.telegram_bot_username
    if _bot_username:
        return _bot_username
    if not settings.telegram_enabled:
        return None
    result = await _call("getMe")
    if isinstance(result, dict) and result.get("username"):
        _bot_username = str(result["username"])
    return _bot_username


async def send_message(chat_id: str | int, text: str) -> bool:
    result = await _call(
        "sendMessage",
        {
            "chat_id": chat_id,
            "text": text,
            "disable_web_page_preview": True,
        },
    )
    return result is not None


def create_link_code(db: Session, user: User) -> tuple[str, datetime]:
    code = secrets.token_hex(4).upper()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=LINK_TTL_MINUTES)
    user.telegram_link_code = code
    user.telegram_link_expires_at = expires_at
    db.commit()
    return code, expires_at


def link_status(user: User) -> dict:
    return {
        "configured": settings.telegram_enabled,
        "linked": bool(user.telegram_chat_id),
        "bot_username": settings.telegram_bot_username,
        "username": user.telegram_username,
    }


async def _handle_start(db: Session, chat_id: str, username: str | None, code: str) -> str:
    user = db.scalar(
        select(User).where(User.telegram_link_code == code.strip().upper())
    )
    if user is None:
        return (
            "That link code is not valid. Open CivicLens → My reports → "
            "Connect Telegram to get a fresh code."
        )
    expires = _as_aware(user.telegram_link_expires_at)
    if expires is not None and expires < datetime.now(timezone.utc):
        user.telegram_link_code = None
        user.telegram_link_expires_at = None
        db.commit()
        return "That link code has expired. Generate a new one in CivicLens."

    user.telegram_chat_id = chat_id
    user.telegram_username = username
    user.telegram_link_code = None
    user.telegram_link_expires_at = None
    db.commit()
    return (
        "✅ Connected to CivicLens.\n\n"
        "You will get a message here whenever one of your reports is "
        "acknowledged, started, or resolved. Send /stop to disconnect."
    )


def _handle_stop(db: Session, chat_id: str) -> str:
    user = db.scalar(select(User).where(User.telegram_chat_id == chat_id))
    if user is None:
        return "This chat is not linked to CivicLens."
    user.telegram_chat_id = None
    user.telegram_username = None
    db.commit()
    return "Disconnected. You will no longer receive CivicLens updates here."


async def process_update(update: dict) -> None:
    message = update.get("message") or update.get("edited_message") or {}
    text = (message.get("text") or "").strip()
    chat = message.get("chat") or {}
    chat_id = chat.get("id")
    if not text or chat_id is None:
        return

    username = (message.get("from") or {}).get("username")
    parts = text.split()
    command = parts[0].split("@")[0].lower()

    with SessionLocal() as db:
        if command in {"/start", "/link"}:
            code = parts[1] if len(parts) > 1 else ""
            if not code:
                reply = (
                    "Open CivicLens → My reports → Connect Telegram and tap "
                    "the link there."
                )
            else:
                reply = await _handle_start(db, str(chat_id), username, code)
        elif command == "/stop":
            reply = _handle_stop(db, str(chat_id))
        else:
            reply = (
                "CivicLens alerts bot.\n"
                "Use the Connect Telegram button in CivicLens → My reports.\n"
                "Send /stop to disconnect."
            )

    await send_message(chat_id, reply)


async def poll_updates() -> None:
    """Long-poll Telegram when no public webhook is available (local demo)."""
    global _poll_offset
    if not settings.telegram_enabled or settings.telegram_mode != "polling":
        return

    logger.info("Telegram polling started")
    backoff = 2.0
    while True:
        payload: dict = {
            "timeout": settings.telegram_poll_timeout_seconds,
            "allowed_updates": ["message", "edited_message"],
        }
        if _poll_offset is not None:
            payload["offset"] = _poll_offset
        try:
            async with httpx.AsyncClient(
                timeout=settings.telegram_poll_timeout_seconds + 15
            ) as client:
                response = await client.post(_api_url("getUpdates"), json=payload)
            if response.status_code >= 400:
                logger.warning(
                    "Telegram getUpdates returned %s: %s",
                    response.status_code,
                    response.text[:300],
                )
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 60)
                continue
            body = response.json()
            updates = body.get("result") or []
            for update in updates:
                _poll_offset = int(update.get("update_id", 0)) + 1
                try:
                    await process_update(update)
                except Exception:
                    logger.exception("Could not process Telegram update")
            backoff = 2.0
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Telegram polling error")
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)
