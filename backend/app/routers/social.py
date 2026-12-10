from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import User
from ..schemas import TweetOut
from ..services.auth import get_current_user
from ..services.x_posts import XPostError, build_tweet_text, post_tweet
from .reports import _get_report

router = APIRouter(prefix="/api/reports", tags=["social"])


@router.post("/{report_id}/tweet", response_model=TweetOut)
async def tweet_report(
    report_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TweetOut:
    report = _get_report(db, report_id)

    if report.user_id != user.id:
        raise HTTPException(
            status_code=403,
            detail="Only the reporter can post this grievance to X.",
        )

    text = build_tweet_text(
        department_handle=report.department.x_handle,
        category_label=report.category.label,
        locality=report.locality,
        description=report.description,
        tracking_number=report.tracking_number,
    )

    if report.x_post_id:
        return TweetOut(
            posted=True,
            tweet_id=report.x_post_id,
            url=f"https://x.com/i/web/status/{report.x_post_id}",
            text=text,
        )

    if not settings.x_enabled:
        raise HTTPException(
            status_code=503,
            detail=(
                "X posting is not configured on this server. Add the X API "
                "keys to backend/.env, or use the tag-on-X button."
            ),
        )

    try:
        result = await asyncio.to_thread(post_tweet, text)
    except XPostError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    report.x_post_id = str(result.get("id") or "") or None
    report.x_posted_at = datetime.now(timezone.utc)
    report.tagged_on_social = True
    db.commit()
    db.refresh(report)

    return TweetOut(
        posted=True,
        tweet_id=report.x_post_id,
        url=(
            f"https://x.com/i/web/status/{report.x_post_id}"
            if report.x_post_id
            else None
        ),
        text=text,
    )
