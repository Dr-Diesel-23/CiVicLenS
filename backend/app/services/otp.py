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
from .auth import normalize_phone, resolve_account_role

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
    if len(phone) == 10 and phone[0] in "6789":
        return f"+91{phone}"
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


def _send_fast2sms(phone: str, code: str) -> None:
    """Send an OTP through Fast2SMS (India)."""
    if not settings.fast2sms_enabled:
        raise HTTPException(
            status_code=503,
            detail=(
                "SMS delivery is not configured. Add FAST2SMS_API_KEY to "
                "backend/.env or use OTP_DELIVERY=console for the demo."
            ),
        )

    number = phone[2:] if len(phone) > 10 and phone.startswith("91") else phone
    if len(number) != 10 or not number.isdigit():
        raise HTTPException(
            status_code=400,
            detail=(
                "Fast2SMS can only deliver to Indian 10-digit mobile numbers. "
                "Use a +91 number or switch to Twilio for other countries."
            ),
        )

    headers = {
        "authorization": settings.fast2sms_api_key or "",
        "Content-Type": "application/json",
    }
    route = (settings.fast2sms_route or "otp").lower()

    if settings.fast2sms_otp_id:
        # New OTP API: sends our generated code through a pre-approved template.
        endpoint = "https://www.fast2sms.com/dev/otp/send"
        payload: dict[str, str | int] = {
            "mobile": number,
            "otp_id": settings.fast2sms_otp_id,
            "otp": code,
            "otp_expiry": max(1, (settings.otp_ttl_seconds + 59) // 60),
            "otp_length": len(code),
        }
        if settings.fast2sms_variables_values:
            payload["variables_values"] = settings.fast2sms_variables_values
    elif route == "q":
        # Quick SMS: send a readable message instead of an OTP template.
        endpoint = "https://www.fast2sms.com/dev/bulkV2"
        payload = {
            "route": "q",
            "message": (
                f"CivicLens OTP is {code}. Valid for "
                f"{max(1, (settings.otp_ttl_seconds + 59) // 60)} minutes. "
                "Do not share this code."
            ),
            "language": "english",
            "numbers": number,
        }
    else:
        endpoint = "https://www.fast2sms.com/dev/bulkV2"
        payload = {
            "route": route,
            "variables_values": code,
            "numbers": number,
        }
        if settings.fast2sms_sender_id:
            payload["sender_id"] = settings.fast2sms_sender_id

    try:
        response = httpx.post(endpoint, json=payload, headers=headers, timeout=12)
        body = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Fast2SMS request failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Could not send the SMS code. Try again."
        ) from exc

    if response.status_code >= 400 or not body.get("return", False):
        logger.warning(
            "Fast2SMS returned %s: %s", response.status_code, str(body)[:300]
        )
        message = body.get("message")
        if isinstance(message, list):
            message = "; ".join(str(item) for item in message)
        raise HTTPException(
            status_code=502,
            detail=message or "Could not send the SMS code. Try again.",
        )


def deliver_code(phone: str, code: str) -> str:
    if settings.otp_delivery == "twilio":
        _send_twilio(phone, code)
        return "sms"
    if settings.otp_delivery == "fast2sms":
        _send_fast2sms(phone, code)
        return "sms"

    logger.warning(
        "DEMO OTP for %s is %s (valid for %ss). Set OTP_DELIVERY=twilio or "
        "fast2sms with credentials to send real SMS messages.",
        mask_phone(phone),
        code,
        settings.otp_ttl_seconds,
    )
    return "console"


def request_challenge(
    db: Session,
    *,
    name: str | None,
    phone_raw: str,
    authority_code: str | None,
    department_id: str | None,
    request_ip: str | None,
    admin_code: str | None = None,
) -> tuple[OtpChallenge, str, str, bool]:
    phone = normalize_phone(phone_raw)

    role, department = resolve_account_role(
        db,
        authority_code=authority_code,
        department_id=department_id,
        admin_code=admin_code,
    )

    existing = db.scalar(select(User).where(User.phone == phone))
    if existing is not None and existing.role in {"authority", "admin"} and role != existing.role:
        if existing.role == "admin":
            raise HTTPException(
                status_code=401,
                detail=(
                    "This number is registered to an admin account. Use the "
                    "Admin tab and enter the access code."
                ),
            )
        raise HTTPException(
            status_code=401,
            detail=(
                "This number is registered to an authority account. Use the "
                "Authority tab and enter the access code."
            ),
        )

    clean_name = " ".join((name or "").split())
    is_new_user = existing is None
    if is_new_user:
        # Registration needs a name; recurring logins do not.
        if len(clean_name) < 2:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "registration_required",
                    "message": (
                        "This mobile number is not registered yet. Enter your "
                        "name to create an account."
                    ),
                },
            )
    else:
        # Keep the stored name; never rename an account from the login form.
        clean_name = existing.name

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
    return challenge, code, delivery, is_new_user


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
        if user.role in {"authority", "admin"} and challenge.role != user.role:
            db.rollback()
            if user.role == "admin":
                raise HTTPException(
                    status_code=401,
                    detail=(
                        "This number is registered to an admin account. Use the "
                        "Admin tab and enter the access code."
                    ),
                )
            raise HTTPException(
                status_code=401,
                detail=(
                    "This number is registered to an authority account. Use the "
                    "Authority tab and enter the access code."
                ),
            )
        if challenge.role in {"authority", "admin"}:
            user.role = challenge.role
            user.department_id = (
                challenge.department_id if challenge.role == "authority" else None
            )
        if not user.name.strip():
            user.name = challenge.name

    db.commit()
    db.refresh(user)
    return user
