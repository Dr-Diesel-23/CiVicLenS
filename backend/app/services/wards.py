from __future__ import annotations

import json
import logging
import math
from dataclasses import dataclass
from functools import lru_cache

from ..config import settings
from ..constants import LOCALITY_POINTS

logger = logging.getLogger("civiclens.wards")

Point = tuple[float, float]
Ring = tuple[Point, ...]
BBox = tuple[float, float, float, float]  # min_lng, min_lat, max_lng, max_lat
IndexedPolygon = tuple[BBox, tuple[Ring, ...]]

# Aliases between BBMP ward spellings and the locality names used by the app.
LOCALITY_ALIASES = {
    "bellanduru": "Bellandur",
    "bellandur": "Bellandur",
}


@dataclass(frozen=True)
class Ward:
    ward_no: int
    ward_name: str
    zone: str | None
    assembly_constituency: str | None
    polygons: tuple[IndexedPolygon, ...]
    bbox: BBox


@dataclass(frozen=True)
class WardMatch:
    ward: Ward
    suggested_locality: str | None
    suggested_locality_distance_meters: float | None


def _normalize(value: str) -> str:
    cleaned = "".join(ch if ch.isalnum() else " " for ch in value.lower())
    return " ".join(cleaned.split())


def _ring_bbox(ring: Ring) -> BBox:
    lngs = [point[0] for point in ring]
    lats = [point[1] for point in ring]
    return (min(lngs), min(lats), max(lngs), max(lats))


def _rings_to_polygon(rings: list[Ring]) -> IndexedPolygon | None:
    if not rings or len(rings[0]) < 4:
        return None
    return (_ring_bbox(rings[0]), tuple(rings))


def _point_in_ring(lng: float, lat: float, ring: Ring) -> bool:
    """Even-odd ray casting. Ring edges are assumed closed."""
    inside = False
    x1, y1 = ring[-1]
    for x2, y2 in ring:
        if (y1 > lat) != (y2 > lat):
            crossing_lng = (x2 - x1) * (lat - y1) / (y2 - y1) + x1
            if lng < crossing_lng:
                inside = not inside
        x1, y1 = x2, y2
    return inside


def _point_in_polygon(lng: float, lat: float, polygon: IndexedPolygon) -> bool:
    bbox, rings = polygon
    if not (bbox[0] <= lng <= bbox[2] and bbox[1] <= lat <= bbox[3]):
        return False
    if not _point_in_ring(lng, lat, rings[0]):
        return False
    # Any ring after the outer one is a hole.
    return not any(_point_in_ring(lng, lat, hole) for hole in rings[1:])


def _point_in_ward(lng: float, lat: float, ward: Ward) -> bool:
    bbox = ward.bbox
    if not (bbox[0] <= lng <= bbox[2] and bbox[1] <= lat <= bbox[3]):
        return False
    return any(_point_in_polygon(lng, lat, polygon) for polygon in ward.polygons)


def _haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6_371_000
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(a))


def _first_property(props: dict, *keys: str):
    for key in keys:
        value = props.get(key)
        if value is not None and str(value).strip() != "":
            return value
    return None


def _parse_ward(feature: dict) -> Ward | None:
    props = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    raw_no = _first_property(props, "ward_no", "Ward_No", "WARD_NO")
    raw_name = _first_property(props, "ward_name", "Ward_Name", "WARD_NAME")
    if raw_no is None or raw_name is None:
        return None
    try:
        ward_no = int(float(raw_no))
    except (TypeError, ValueError):
        return None

    geom_type = geometry.get("type")
    coordinates = geometry.get("coordinates") or []
    raw_polygons = coordinates if geom_type == "MultiPolygon" else [coordinates]

    polygons: list[IndexedPolygon] = []
    for raw_polygon in raw_polygons:
        rings: list[Ring] = []
        for raw_ring in raw_polygon:
            if not isinstance(raw_ring, (list, tuple)):
                continue
            ring = tuple(
                (float(point[0]), float(point[1]))
                for point in raw_ring
                if isinstance(point, (list, tuple)) and len(point) >= 2
            )
            if len(ring) >= 4:
                if ring[0] != ring[-1]:
                    ring = ring + (ring[0],)
                rings.append(ring)
        polygon = _rings_to_polygon(rings)
        if polygon is not None:
            polygons.append(polygon)
    if not polygons:
        return None

    outer_bboxes = [polygon[0] for polygon in polygons]
    bbox: BBox = (
        min(box[0] for box in outer_bboxes),
        min(box[1] for box in outer_bboxes),
        max(box[2] for box in outer_bboxes),
        max(box[3] for box in outer_bboxes),
    )
    return Ward(
        ward_no=ward_no,
        ward_name=str(raw_name).strip(),
        zone=(
            str(value).strip()
            if (value := _first_property(props, "zone", "Sc5_2"))
            else None
        ),
        assembly_constituency=(
            str(value).strip()
            if (value := _first_property(props, "assembly_constituency", "Assembly_C"))
            else None
        ),
        polygons=tuple(polygons),
        bbox=bbox,
    )


@lru_cache(maxsize=1)
def _load_wards() -> tuple[Ward, ...]:
    path = settings.wards_geojson_path
    if not path.is_file():
        logger.warning("BBMP ward polygons not found at %s; ward lookup is off.", path)
        return ()
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        logger.exception("Could not read BBMP ward polygons from %s", path)
        return ()

    wards: list[Ward] = []
    for feature in payload.get("features", []):
        ward = _parse_ward(feature)
        if ward is not None:
            wards.append(ward)
    logger.info("Loaded %s BBMP ward polygons from %s", len(wards), path.name)
    return tuple(wards)


@lru_cache(maxsize=1)
def _wards_by_number() -> dict[int, Ward]:
    return {ward.ward_no: ward for ward in _load_wards()}


@lru_cache(maxsize=1)
def _wards_by_name() -> dict[str, Ward]:
    return {_normalize(ward.ward_name): ward for ward in _load_wards()}


def wards_available() -> bool:
    return bool(_load_wards())


def ward_by_number(ward_no: int) -> Ward | None:
    return _wards_by_number().get(ward_no)


def ward_by_name(ward_name: str) -> Ward | None:
    return _wards_by_name().get(_normalize(ward_name))


def _ward_for_point(latitude: float, longitude: float) -> Ward | None:
    for ward in _load_wards():
        if _point_in_ward(longitude, latitude, ward):
            return ward
    return None


def _suggest_locality(
    ward: Ward, latitude: float, longitude: float
) -> tuple[str | None, float | None]:
    """Pick the locality name the app should show for a pin inside this ward.

    Preference order:
    1. A covered locality whose name matches the ward name (or an alias).
    2. The nearest covered locality centroid that lies inside the same ward.
    """
    covered = {_normalize(point["name"]): point["name"] for point in LOCALITY_POINTS}
    ward_key = _normalize(ward.ward_name)
    for key in (ward_key, _normalize(LOCALITY_ALIASES.get(ward_key, ""))):
        if key and key in covered:
            point = next(
                item for item in LOCALITY_POINTS if _normalize(item["name"]) == key
            )
            distance = _haversine_meters(
                latitude, longitude, point["latitude"], point["longitude"]
            )
            return covered[key], distance

    best: tuple[str, float] | None = None
    for point in LOCALITY_POINTS:
        lng, lat = point["longitude"], point["latitude"]
        if not _point_in_ward(lng, lat, ward):
            continue
        distance = _haversine_meters(latitude, longitude, lat, lng)
        if best is None or distance < best[1]:
            best = (point["name"], distance)
    return best if best is not None else (None, None)


def ward_for_point(latitude: float, longitude: float) -> WardMatch | None:
    """Resolve a coordinate to its BBMP ward using the bundled ward polygons."""
    ward = _ward_for_point(latitude, longitude)
    if ward is None:
        return None
    locality, distance = _suggest_locality(ward, latitude, longitude)
    return WardMatch(
        ward=ward,
        suggested_locality=locality,
        suggested_locality_distance_meters=distance,
    )
