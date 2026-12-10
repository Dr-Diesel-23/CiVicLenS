from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import GeocodeCache

logger = logging.getLogger("civiclens.geocode")

_lock = asyncio.Lock()
_last_request_at = 0.0


def cache_key(latitude: float, longitude: float) -> str:
    # Roughly 11 m precision: enough for a civic report, and it keeps the
    # Nominatim cache small.
    return f"{latitude:.4f},{longitude:.4f}"


def _first(address: dict, *keys: str) -> str | None:
    for key in keys:
        value = address.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _row_to_dict(row: GeocodeCache, *, cached: bool) -> dict:
    return {
        "display_name": row.display_name or None,
        "suburb": row.suburb,
        "neighbourhood": row.neighbourhood,
        "city": row.city,
        "state": row.state,
        "postcode": row.postcode,
        "latitude": row.latitude,
        "longitude": row.longitude,
        "cached": cached,
    }


async def reverse_geocode(
    db: Session, latitude: float, longitude: float
) -> dict | None:
    """Return a cached or freshly fetched Nominatim reverse-geocode result."""
    if not settings.nominatim_enabled:
        return None

    key = cache_key(latitude, longitude)
    cached_row = db.scalar(select(GeocodeCache).where(GeocodeCache.cache_key == key))
    if cached_row is not None:
        return _row_to_dict(cached_row, cached=True)

    global _last_request_at
    async with _lock:
        # Another request may have filled the cache while we waited.
        cached_row = db.scalar(
            select(GeocodeCache).where(GeocodeCache.cache_key == key)
        )
        if cached_row is not None:
            return _row_to_dict(cached_row, cached=True)

        delay = settings.nominatim_min_interval_seconds - (
            time.monotonic() - _last_request_at
        )
        if delay > 0:
            await asyncio.sleep(delay)

        params = {
            "lat": f"{latitude:.6f}",
            "lon": f"{longitude:.6f}",
            "format": "jsonv2",
            "addressdetails": 1,
            "zoom": 18,
        }
        headers = {
            "User-Agent": settings.nominatim_user_agent,
            "Accept": "application/json",
            "Accept-Language": "en",
        }

        try:
            async with httpx.AsyncClient(
                timeout=settings.nominatim_timeout_seconds
            ) as client:
                response = await client.get(
                    f"{settings.nominatim_base_url.rstrip('/')}/reverse",
                    params=params,
                    headers=headers,
                )
        except httpx.HTTPError as exc:
            logger.warning("Nominatim request failed: %s", exc)
            return None
        finally:
            _last_request_at = time.monotonic()

        if response.status_code != 200:
            logger.warning(
                "Nominatim returned %s: %s",
                response.status_code,
                response.text[:200],
            )
            return None

        try:
            payload = response.json()
        except ValueError:
            logger.warning("Nominatim returned invalid JSON")
            return None

        address = payload.get("address") or {}
        row = GeocodeCache(
            cache_key=key,
            latitude=latitude,
            longitude=longitude,
            display_name=str(payload.get("display_name") or "")[:2000],
            suburb=_first(address, "suburb", "quarter", "residential"),
            neighbourhood=_first(address, "neighbourhood", "city_district"),
            city=_first(address, "city", "town", "municipality", "village"),
            state=_first(address, "state"),
            postcode=_first(address, "postcode"),
            created_at=datetime.now(timezone.utc),
        )
        db.add(row)
        try:
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Could not cache reverse-geocode result")
            return None
        db.refresh(row)
        return _row_to_dict(row, cached=False)
