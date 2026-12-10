from __future__ import annotations

import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..models import Department, User
from ..schemas import AuthResponse, LoginRequest, UserOut
from ..services.auth import create_token, get_current_user, normalize_phone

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
    phone = normalize_phone(payload.phone)
    name = payload.name.strip()

    department = None
    wants_authority = bool(payload.authority_code or payload.department_id)

    if wants_authority:
        # The access code is required for every authority sign-in, even when
        # only a department is supplied. Never let department_id alone promote
        # an account.
        if not payload.authority_code or not secrets.compare_digest(
            payload.authority_code.strip(), settings.authority_access_code
        ):
            raise HTTPException(
                status_code=401, detail="That authority access code is not valid."
            )
        if not payload.department_id:
            raise HTTPException(status_code=400, detail="Select your department.")
        department = db.get(Department, payload.department_id)
        if department is None:
            raise HTTPException(status_code=400, detail="Unknown department.")

    user = db.scalar(select(User).where(User.phone == phone))

    if user is None:
        user = User(
            id=uuid.uuid4().hex,
            name=name,
            phone=phone,
            role="authority" if wants_authority else "citizen",
            department_id=department.id if department else None,
        )
        db.add(user)
    else:
        user.name = name or user.name
        if wants_authority:
            user.role = "authority"
        if department is not None:
            user.department_id = department.id

    db.commit()
    user = _load_user(db, user.id)
    token = create_token(user.id)
    return AuthResponse(
        access_token=token, user=UserOut.model_validate(user)
    )


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/logout", status_code=204)
def logout() -> None:
    # Tokens are stateless in the demo; the client simply drops its copy.
    return None
