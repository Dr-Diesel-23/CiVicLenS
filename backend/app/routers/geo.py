from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..schemas import GeocodeOut, WardOut
from ..services.geocode import reverse_geocode
from ..services.wards import ward_for_point

router = APIRouter(prefix="/api/geo", tags=["geo"])


@router.get("/ward", response_model=WardOut)
def ward(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
) -> WardOut:
    """Resolve a pin to its BBMP ward using the bundled ward polygons."""
    if not settings.wards_enabled:
        raise HTTPException(status_code=503, detail="Ward lookup is not configured.")

    match = ward_for_point(lat, lng)
    if match is None:
        raise HTTPException(
            status_code=404, detail="No BBMP ward covers this point."
        )
    return WardOut(
        ward_no=match.ward.ward_no,
        ward_name=match.ward.ward_name,
        zone=match.ward.zone,
        assembly_constituency=match.ward.assembly_constituency,
        suggested_locality=match.suggested_locality,
        suggested_locality_distance_meters=(
            round(match.suggested_locality_distance_meters, 1)
            if match.suggested_locality_distance_meters is not None
            else None
        ),
    )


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
