from __future__ import annotations

import logging

import requests
from requests_oauthlib import OAuth1Session

from ..config import settings

logger = logging.getLogger("civiclens.x")


class XPostError(RuntimeError):
    pass


def build_tweet_text(
    *,
    department_handle: str,
    category_label: str,
    locality: str,
    description: str,
    tracking_number: str,
) -> str:
    prefix = f"{department_handle} {category_label} in {locality}: "
    suffix = f"\nTracking {tracking_number} #CivicLens #Bengaluru"
    description = " ".join(description.split())
    available = max(20, 280 - len(prefix) - len(suffix))
    if len(description) > available:
        description = description[: available - 1].rstrip() + "…"
    return f"{prefix}{description}{suffix}"[:280]


def post_tweet(text: str) -> dict:
    if not settings.x_enabled:
        raise XPostError("X posting is not configured on this server.")

    session = OAuth1Session(
        settings.x_api_key,
        client_secret=settings.x_api_secret,
        resource_owner_key=settings.x_access_token,
        resource_owner_secret=settings.x_access_token_secret,
    )
    try:
        response = requests.post(
            f"{settings.x_api_base_url.rstrip('/')}/tweets",
            json={"text": text},
            auth=session.auth,
            timeout=15,
        )
    except requests.RequestException as exc:
        raise XPostError(f"Could not reach X: {exc}") from exc

    if response.status_code >= 400:
        detail = response.text[:300]
        logger.warning("X API returned %s: %s", response.status_code, detail)
        raise XPostError(f"X rejected the post ({response.status_code}).")

    try:
        return response.json()["data"]
    except (ValueError, KeyError) as exc:
        raise XPostError("X returned an unexpected response.") from exc
