from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import time
from typing import Annotated

import phonenumbers
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Department, User

DEFAULT_PHONE_REGION = "IN"
_MOBILE_TYPES = {
    phonenumbers.PhoneNumberType.MOBILE,
    phonenumbers.PhoneNumberType.FIXED_LINE_OR_MOBILE,
}


def normalize_phone(raw: str) -> str:
    """Validate a real phone number and return a stable storage format.

    Indian numbers are stored as the 10-digit national number (matching the
    seeded demo accounts); other countries use E.164 digits without the ``+``.
    Random digit strings, alphabetic input, and invalid prefixes are rejected.
    """
    value = (raw or "").strip()
    if not value:
        raise HTTPException(status_code=400, detail="Enter your phone number.")
    if re.search(r"[A-Za-z]", value):
        raise HTTPException(
            status_code=400,
            detail="Enter a valid mobile number using digits only.",
        )

    try:
        number = phonenumbers.parse(value, DEFAULT_PHONE_REGION)
    except phonenumbers.NumberParseException as exc:
        raise HTTPException(
            status_code=400,
            detail="Enter a valid mobile number, including the country code if outside India.",
        ) from exc

    if not phonenumbers.is_possible_number(number) or not phonenumbers.is_valid_number(
        number
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "That is not a valid mobile number. Indian numbers must be 10 digits "
                "starting with 6, 7, 8, or 9."
            ),
        )

    if phonenumbers.number_type(number) not in _MOBILE_TYPES:
        raise HTTPException(
            status_code=400, detail="Enter a mobile number, not a landline."
        )

    if number.country_code == 91:
        return str(number.national_number)
    return phonenumbers.format_number(
        number, phonenumbers.PhoneNumberFormat.E164
    ).lstrip("+")


def resolve_authority_department(
    db: Session,
    authority_code: str | None,
    department_id: str | None,
) -> Department | None:
    """Validate the shared authority code and return the requested department.

    Returns ``None`` for a citizen sign-in. Passing a department without the
    access code is always rejected so a department id can never promote an
    account on its own.
    """
    if not authority_code and not department_id:
        return None
    if not authority_code or not secrets.compare_digest(
        authority_code.strip(), settings.authority_access_code
    ):
        raise HTTPException(
            status_code=401, detail="That authority access code is not valid."
        )
    if not department_id:
        raise HTTPException(status_code=400, detail="Select your department.")
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(status_code=400, detail="Unknown department.")
    return department


def resolve_account_role(
    db: Session,
    *,
    authority_code: str | None,
    department_id: str | None,
    admin_code: str | None,
) -> tuple[str, Department | None]:
    """Resolve the account role requested at sign-in.

    Returns ``("admin", None)`` for a valid admin code, ``("authority",
    department)`` for a valid authority code + department, or
    ``("citizen", None)`` when neither was supplied.
    """
    if admin_code:
        if not secrets.compare_digest(admin_code.strip(), settings.admin_access_code):
            raise HTTPException(
                status_code=401, detail="That admin access code is not valid."
            )
        return "admin", None
    department = resolve_authority_department(db, authority_code, department_id)
    if department is not None:
        return "authority", department
    return "citizen", None


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def create_token(user_id: str, *, ttl_days: int | None = None) -> str:
    ttl = ttl_days if ttl_days is not None else settings.auth_token_ttl_days
    payload = {"sub": user_id, "exp": int(time.time()) + ttl * 86_400}
    body = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = hmac.new(
        settings.auth_secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256
    ).hexdigest()
    return f"{body}.{signature}"


def decode_token(token: str) -> str | None:
    try:
        body, signature = token.split(".", 1)
        expected = hmac.new(
            settings.auth_secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(signature, expected):
            return None
        payload = json.loads(_b64decode(body))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        subject = payload.get("sub")
        return str(subject) if subject else None
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        return None


def _bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def get_optional_user(
    authorization: Annotated[str | None, Header()] = None,
    db: Session = Depends(get_db),
) -> User | None:
    token = _bearer_token(authorization)
    if token is None:
        return None
    user_id = decode_token(token)
    if user_id is None:
        return None
    return db.get(User, user_id)


def get_current_user(user: User | None = Depends(get_optional_user)) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in to continue.")
    return user


def get_authority_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "authority":
        raise HTTPException(
            status_code=403, detail="This action requires an authority account."
        )
    return user


def get_admin_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(
            status_code=403, detail="This action requires an admin account."
        )
    return user
