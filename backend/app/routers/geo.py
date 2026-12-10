from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..schemas import GeocodeOut
from ..services.geocode import reverse_geocode

router = APIRouter(prefix="/api/geo", tags=["geo"])


@router.get("/reverse", response_model=GeocodeOut)
async def reverse(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    db: Session = Depends(get_db),
) -> GeocodeOut:
    if not settings.nominatim_enabled:
        raise HTTPException(status_code=503, detail="Reverse geocoding is disabled.")

    result = await reverse_geocode(db, lat, lng)
    if result is None:
        raise HTTPException(
            status_code=502,
            detail="Could not look up this location right now. Try again.",
        )
    return GeocodeOut(**result)
