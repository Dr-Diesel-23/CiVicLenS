from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..models import OtpChallenge, User
from .auth import normalize_phone, resolve_authority_department

logger = logging.getLogger("civiclens.otp")

_HOUR = timedelta(hours=1)
_CLEANUP_AGE = timedelta(days=1)


def _as_aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def mask_phone(phone: str) -> str:
    visible = phone[-4:]
    return "•" * max(0, len(phone) - 4) + visible


def _hash_code(code: str, salt: str) -> str:
    # PBKDF2 + the server secret means a leaked database alone cannot be used
    # to brute-force a six-digit code.
    material = f"{salt}:{settings.auth_secret}".encode("utf-8")
    return hashlib.pbkdf2_hmac("sha256", code.encode("utf-8"), material, 120_000).hex()


def _new_code() -> str:
    length = max(4, min(settings.otp_length, 8))
    return f"{secrets.randbelow(10 ** length):0{length}d}"


def _e164(phone: str) -> str:
    if phone.startswith("+"):
        return phone
    if len(phone) == 10:
        return f"{settings.otp_country_code}{phone}"
    return f"+{phone}"


def _send_twilio(phone: str, code: str) -> None:
    if not settings.twilio_enabled:
        raise HTTPException(
            status_code=503,
            detail=(
                "SMS delivery is not configured. Add the Twilio credentials "
                "to backend/.env or use OTP_DELIVERY=console for the demo."
            ),
        )

    data = {
        "To": _e164(phone),
        "Body": (
            f"CivicLens code: {code}. It expires in "
            f"{settings.otp_ttl_seconds // 60} minutes. Do not share it."
        ),
    }
    if settings.twilio_messaging_service_sid:
        data["MessagingServiceSid"] = settings.twilio_messaging_service_sid
    else:
        data["From"] = settings.twilio_from_number or ""

    try:
        response = httpx.post(
            "https://api.twilio.com/2010-04-01/Accounts/"
            f"{settings.twilio_account_sid}/Messages.json",
            data=data,
            auth=(settings.twilio_account_sid or "", settings.twilio_auth_token or ""),
            timeout=12,
        )
    except httpx.HTTPError as exc:
        logger.warning("Twilio request failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Could not send the SMS code. Try again."
        ) from exc

    if response.status_code >= 400:
        logger.warning(
            "Twilio returned %s: %s", response.status_code, response.text[:300]
        )
        raise HTTPException(
            status_code=502, detail="Could not send the SMS code. Try again."
        )


def deliver_code(phone: str, code: str) -> str:
    if settings.otp_delivery == "twilio":
        _send_twilio(phone, code)
        return "sms"

    logger.warning(
        "DEMO OTP for %s is %s (valid for %ss). Set OTP_DELIVERY=twilio "
        "to send real SMS messages.",
        mask_phone(phone),
        code,
        settings.otp_ttl_seconds,
    )
    return "console"


def request_challenge(
    db: Session,
    *,
    name: str,
    phone_raw: str,
    authority_code: str | None,
    department_id: str | None,
    request_ip: str | None,
) -> tuple[OtpChallenge, str, str]:
    phone = normalize_phone(phone_raw)
    clean_name = " ".join(name.split())
    if len(clean_name) < 2:
        raise HTTPException(status_code=400, detail="Enter your full name.")

    department = resolve_authority_department(db, authority_code, department_id)
    role = "authority" if department is not None else "citizen"

    existing = db.scalar(select(User).where(User.phone == phone))
    if existing is not None and existing.role == "authority" and role != "authority":
        raise HTTPException(
            status_code=401,
            detail=(
                "This number is registered to an authority account. Use the "
                "Authority tab and enter the access code."
            ),
        )

    now = datetime.now(timezone.utc)
    latest = db.scalar(
        select(OtpChallenge)
        .where(OtpChallenge.phone == phone)
        .order_by(OtpChallenge.created_at.desc())
        .limit(1)
    )
    latest_created = _as_aware(latest.created_at) if latest else None
    if latest_created and latest_created > now - timedelta(
        seconds=settings.otp_resend_seconds
    ):
        wait = settings.otp_resend_seconds - int((now - latest_created).total_seconds())
        raise HTTPException(
            status_code=429,
            detail=f"Wait {max(wait, 1)} seconds before requesting another code.",
        )

    recent = db.scalar(
        select(func.count())
        .select_from(OtpChallenge)
        .where(
            OtpChallenge.phone == phone,
            OtpChallenge.created_at > now - _HOUR,
        )
    )
    if (recent or 0) >= settings.otp_max_per_hour:
        raise HTTPException(
            status_code=429,
            detail="Too many codes requested for this number. Try again later.",
        )

    # Only the newest challenge may be used. This prevents an old code from
    # remaining valid after a resend.
    db.execute(
        update(OtpChallenge)
        .where(
            OtpChallenge.phone == phone,
            OtpChallenge.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    code = _new_code()
    salt = secrets.token_hex(16)
    challenge = OtpChallenge(
        id=secrets.token_hex(16),
        phone=phone,
        name=clean_name,
        role=role,
        department_id=department.id if department else None,
        code_salt=salt,
        code_hash=_hash_code(code, salt),
        attempts=0,
        expires_at=now + timedelta(seconds=settings.otp_ttl_seconds),
        created_at=now,
        request_ip=(request_ip or "")[:64] or None,
    )
    db.add(challenge)

    try:
        delivery = deliver_code(phone, code)
        db.execute(
            delete(OtpChallenge).where(
                OtpChallenge.expires_at < now - _CLEANUP_AGE
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(challenge)
    return challenge, code, delivery


def verify_challenge(
    db: Session,
    *,
    challenge_id: str,
    phone_raw: str,
    code: str,
) -> User:
    phone = normalize_phone(phone_raw)
    challenge = db.get(OtpChallenge, challenge_id)
    if challenge is None or challenge.phone != phone:
        raise HTTPException(
            status_code=401, detail="That verification code is not valid."
        )

    now = datetime.now(timezone.utc)
    if challenge.consumed_at is not None:
        raise HTTPException(
            status_code=401,
            detail="This code was already used. Request a new one.",
        )
    expires = _as_aware(challenge.expires_at)
    if expires is None or expires < now:
        raise HTTPException(
            status_code=401, detail="This code has expired. Request a new one."
        )
    if challenge.attempts >= settings.otp_max_attempts:
        raise HTTPException(
            status_code=429,
            detail="Too many incorrect attempts. Request a new code.",
        )

    challenge.attempts += 1
    expected = _hash_code(code.strip(), challenge.code_salt)
    if not hmac.compare_digest(challenge.code_hash, expected):
        remaining = max(settings.otp_max_attempts - challenge.attempts, 0)
        db.commit()
        if remaining == 0:
            raise HTTPException(
                status_code=429,
                detail="Too many incorrect attempts. Request a new code.",
            )
        raise HTTPException(
            status_code=401,
            detail=(
                f"Incorrect code. {remaining} "
                f"attempt{'s' if remaining != 1 else ''} left."
            ),
        )

    challenge.consumed_at = now
    user = db.scalar(select(User).where(User.phone == phone))
    if user is None:
        user = User(
            id=uuid.uuid4().hex,
            name=challenge.name,
            phone=phone,
            role=challenge.role,
            department_id=challenge.department_id,
        )
        db.add(user)
    else:
        if user.role == "authority" and challenge.role != "authority":
            db.rollback()
            raise HTTPException(
                status_code=401,
                detail=(
                    "This number is registered to an authority account. Use the "
                    "Authority tab and enter the access code."
                ),
            )
        if challenge.role == "authority":
            user.role = "authority"
            user.department_id = challenge.department_id
        if not user.name.strip():
            user.name = challenge.name

    db.commit()
    db.refresh(user)
    return user
