from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..models import User
from ..schemas import (
    AuthResponse,
    LoginRequest,
    OtpRequestIn,
    OtpRequestOut,
    OtpVerifyIn,
    UserOut,
)
from ..services.auth import (
    create_token,
    get_current_user,
    normalize_phone,
    resolve_account_role,
)
from ..services.otp import mask_phone, request_challenge, verify_challenge

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _load_user(db: Session, user_id: str) -> User:
    user = db.scalar(
        select(User).options(joinedload(User.department)).where(User.id == user_id)
    )
    if user is None:
        raise HTTPException(status_code=404, detail="Account not found.")
    return user


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    if not settings.allow_legacy_login:
        raise HTTPException(
            status_code=403,
            detail=(
                "Passwordless sign-in is disabled. Verify your phone with the "
                "one-time code instead."
            ),
        )

    phone = normalize_phone(payload.phone)
    name = payload.name.strip()
    role, department = resolve_account_role(
        db,
        authority_code=payload.authority_code,
        department_id=payload.department_id,
        admin_code=payload.admin_code,
    )

    user = db.scalar(select(User).where(User.phone == phone))

    if user is None:
        user = User(
            id=uuid.uuid4().hex,
            name=name,
            phone=phone,
            role=role,
            department_id=department.id if department else None,
        )
        db.add(user)
    else:
        user.name = name or user.name
        if role in {"authority", "admin"}:
            user.role = role
            user.department_id = department.id if department else None

    db.commit()
    user = _load_user(db, user.id)
    token = create_token(user.id)
    return AuthResponse(
        access_token=token, user=UserOut.model_validate(user)
    )


@router.post("/otp/request", response_model=OtpRequestOut)
def request_otp(
    payload: OtpRequestIn,
    request: Request,
    db: Session = Depends(get_db),
) -> OtpRequestOut:
    challenge, code, delivery, is_new_user = request_challenge(
        db,
        name=payload.name,
        phone_raw=payload.phone,
        authority_code=payload.authority_code,
        department_id=payload.department_id,
        admin_code=payload.admin_code,
        request_ip=request.client.host if request.client else None,
    )
    return OtpRequestOut(
        challenge_id=challenge.id,
        phone_masked=mask_phone(challenge.phone),
        expires_in=settings.otp_ttl_seconds,
        resend_in=settings.otp_resend_seconds,
        delivery=delivery,
        is_new_user=is_new_user,
        name=challenge.name,
        debug_code=code if settings.otp_debug_code_enabled else None,
    )


@router.post("/otp/verify", response_model=AuthResponse)
def verify_otp(
    payload: OtpVerifyIn,
    db: Session = Depends(get_db),
) -> AuthResponse:
    user = verify_challenge(
        db,
        challenge_id=payload.challenge_id,
        phone_raw=payload.phone,
        code=payload.code,
    )
    user = _load_user(db, user.id)
    return AuthResponse(
        access_token=create_token(user.id),
        user=UserOut.model_validate(user),
    )


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/logout", status_code=204)
def logout() -> None:
    # Tokens are stateless in the demo; the client simply drops its copy.
    return None
