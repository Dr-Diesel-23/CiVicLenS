from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..models import Category
from ..schemas import ClassifyOut
from ..services.classifier import CategoryInfo, classify

router = APIRouter(prefix="/api/classify", tags=["ai"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


@router.post("", response_model=ClassifyOut)
async def classify_issue(
    image: UploadFile | None = File(default=None),
    description: str | None = Form(default=None),
    locality: str = Form(default=""),
    db: Session = Depends(get_db),
) -> ClassifyOut:
    if image is None and not (description and description.strip()):
        raise HTTPException(
            status_code=422,
            detail="Provide an image or a short description to analyse.",
        )

    image_bytes = None
    filename = None
    if image is not None:
        if image.content_type and image.content_type not in ALLOWED_TYPES:
            raise HTTPException(
                status_code=415,
                detail="Unsupported image format. Use JPEG, PNG, or WebP.",
            )
        image_bytes = await image.read(settings.max_upload_bytes + 1)
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Uploaded image is empty.")
        if len(image_bytes) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=413,
                detail=(
                    "Image exceeds the "
                    f"{settings.max_upload_bytes // (1024 * 1024)} MB limit."
                ),
            )
        filename = image.filename

    categories = db.scalars(
        select(Category).options(joinedload(Category.department)).order_by(Category.id)
    ).all()
    if not categories:
        raise HTTPException(status_code=503, detail="Categories are not seeded yet.")

    infos = [
        CategoryInfo(
            id=category.id,
            label=category.label,
            department_id=category.department_id,
            department_short_name=category.department.short_name,
        )
        for category in categories
    ]

    result = classify(
        image_bytes=image_bytes,
        filename=filename,
        description=description,
        locality=locality,
        categories=infos,
    )

    return ClassifyOut(
        category_id=result.category.id,
        category_label=result.category.label,
        department_id=result.category.department_id,
        department_short_name=result.category.department_short_name,
        severity=result.severity,  # type: ignore[arg-type]
        confidence=result.confidence,
        title=result.title,
        description=result.description,
        tags=result.tags,
        evidence=result.evidence,
        engine=result.engine,
        notes=result.notes,
    )
