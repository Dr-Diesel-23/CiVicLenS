from __future__ import annotations

import base64
import json
import logging
import re
from dataclasses import dataclass, field

import httpx

from ..config import settings

logger = logging.getLogger(__name__)

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "potholes": [
        "pothole",
        "road",
        "asphalt",
        "crack",
        "bump",
        "sinkhole",
        "footpath",
        "pavement",
        "tar",
    ],
    "garbage": [
        "garbage",
        "trash",
        "waste",
        "litter",
        "dump",
        "bin",
        "debris",
        "rotting",
        "smell",
    ],
    "streetlight": [
        "streetlight",
        "street light",
        "street lamp",
        "lamp",
        "light pole",
        "dark",
        "bulb",
        "lights out",
    ],
    "water": [
        "water",
        "leak",
        "leakage",
        "pipe",
        "supply",
        "tap",
        "borewell",
        "cauvery",
        "sewage",
    ],
    "power": [
        "power",
        "electric",
        "current",
        "outage",
        "transformer",
        "wire",
        "voltage",
        "bescom",
        "shock",
    ],
    "traffic": [
        "traffic",
        "signal",
        "jam",
        "congestion",
        "zebra",
        "parking",
        "drain",
        "flood",
        "waterlog",
        "junction",
    ],
}

HIGH_SEVERITY_WORDS = [
    "deep",
    "huge",
    "large",
    "overflow",
    "overflowing",
    "live wire",
    "accident",
    "danger",
    "injury",
    "child",
    "school",
    "hospital",
    "gushing",
    "blocked",
    "severe",
]
LOW_SEVERITY_WORDS = ["minor", "small", "slight", "cosmetic", "slightly"]

SEVERITY_ORDER = {"low": 0, "medium": 1, "high": 2}

ISSUE_PHRASES = {
    "potholes": "pothole and road damage issue",
    "garbage": "garbage accumulation issue",
    "streetlight": "non-working streetlight issue",
    "water": "water supply or leakage issue",
    "power": "power supply issue",
    "traffic": "traffic signal or waterlogging issue",
}


@dataclass
class CategoryInfo:
    id: str
    label: str
    department_id: str
    department_short_name: str


@dataclass
class Classification:
    category: CategoryInfo
    severity: str
    confidence: float
    title: str
    description: str
    tags: list[str] = field(default_factory=list)
    engine: str = "heuristic"
    notes: str | None = None


def _score_categories(text: str) -> dict[str, int]:
    haystack = text.lower()
    return {
        category_id: sum(haystack.count(keyword) for keyword in keywords)
        for category_id, keywords in CATEGORY_KEYWORDS.items()
    }


def _severity(text: str) -> str:
    haystack = text.lower()
    high = sum(1 for word in HIGH_SEVERITY_WORDS if word in haystack)
    low = sum(1 for word in LOW_SEVERITY_WORDS if word in haystack)
    if high > low:
        return "high"
    if low > high:
        return "low"
    return "medium"


def _clean_hint(description: str | None) -> str:
    if not description:
        return ""
    compact = " ".join(description.split())
    return compact[:400]


def _build_description(
    category: CategoryInfo,
    locality: str,
    severity: str,
    hint: str,
) -> str:
    place = locality.strip() or "the neighbourhood"
    phrase = ISSUE_PHRASES.get(category.id, f"{category.label.lower()} issue")
    intro = {
        "high": f"A serious {phrase} has been reported in {place} and needs urgent attention.",
        "medium": f"Residents of {place} have reported a {phrase} that needs attention.",
        "low": f"A minor {phrase} has been noticed in {place}.",
    }[severity]

    if hint:
        intro += f' The reporter described it as: "{hint}"'

    impact = {
        "high": "It is creating a safety risk for residents, pedestrians, and vehicles.",
        "medium": "It is inconveniencing residents and may worsen if left unattended.",
        "low": "It is a small issue but should be fixed during the next maintenance round.",
    }[severity]

    return (
        f"{intro} {impact} "
        f"Requesting {category.department_short_name} to inspect the location, "
        f"take corrective action, and share an update on the resolution timeline."
    )


def _heuristic(
    description: str | None,
    filename: str | None,
    locality: str,
    categories: list[CategoryInfo],
) -> Classification:
    text = " ".join(part for part in [description or "", filename or ""] if part)
    scores = _score_categories(text)

    by_id = {category.id: category for category in categories}
    best_id = max(scores, key=lambda key: scores[key]) if scores else None
    best_score = scores.get(best_id, 0) if best_id else 0

    if best_id not in by_id or best_score == 0:
        best_id = categories[0].id
        best_score = 0

    category = by_id[best_id]
    severity = _severity(text)
    confidence = min(0.62 + 0.06 * best_score, 0.88) if best_score else 0.45

    tags = [tag for tag in CATEGORY_KEYWORDS.get(best_id, []) if tag in text.lower()][:5]
    if not tags:
        tags = [category.id]

    return Classification(
        category=category,
        severity=severity,
        confidence=round(confidence, 2),
        title=f"{category.label} in {locality.strip() or 'the neighbourhood'}",
        description=_build_description(category, locality, severity, _clean_hint(description)),
        tags=tags,
        engine="heuristic",
        notes=(
            "Keyword fallback used. Set VLM_API_KEY to enable vision-based classification."
            if not settings.vlm_enabled
            else None
        ),
    )


def _extract_json(raw: str) -> dict:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("Model did not return a JSON object.")
    return json.loads(cleaned[start : end + 1])


def _vlm(
    image_bytes: bytes | None,
    description: str | None,
    locality: str,
    categories: list[CategoryInfo],
) -> Classification:
    allowed = ", ".join(f"{c.id} ({c.label})" for c in categories)
    prompt = (
        "You are CivicLens, a civic complaint assistant for Bengaluru. "
        "Analyse the photo and the reporter's hint, then classify the issue.\n"
        f"Allowed category ids: {allowed}.\n"
        f"Locality: {locality or 'unknown'}.\n"
        f"Reporter hint: {description or '(none)'}\n\n"
        "Return ONLY a JSON object with keys: category_id (one of the allowed ids), "
        "severity (low|medium|high), confidence (0-1), title (max 90 chars), "
        "description (a formal complaint of 2-4 sentences, ready to send to the "
        "department, mentioning the locality and requesting inspection and a "
        "resolution timeline), tags (array of up to 5 short strings)."
    )

    content: list[dict] = [{"type": "text", "text": prompt}]
    if image_bytes:
        mime = "image/jpeg"
        if image_bytes.startswith(b"\x89PNG"):
            mime = "image/png"
        elif image_bytes[:4] == b"RIFF":
            mime = "image/webp"
        encoded = base64.b64encode(image_bytes).decode("ascii")
        content.append(
            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}}
        )

    response = httpx.post(
        f"{settings.vlm_base_url.rstrip('/')}/chat/completions",
        headers={
            "Authorization": f"Bearer {settings.vlm_api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": settings.vlm_model,
            "temperature": 0.2,
            "messages": [{"role": "user", "content": content}],
        },
        timeout=settings.vlm_timeout_seconds,
    )
    response.raise_for_status()
    raw = response.json()["choices"][0]["message"]["content"]
    payload = _extract_json(raw)

    by_id = {category.id: category for category in categories}
    category = by_id.get(str(payload.get("category_id", "")).strip())
    if category is None:
        raise ValueError("Model returned an unknown category id.")

    severity = str(payload.get("severity", "medium")).lower()
    if severity not in SEVERITY_ORDER:
        severity = "medium"

    confidence = float(payload.get("confidence", 0.7))
    confidence = max(0.0, min(1.0, confidence))

    title = str(payload.get("title") or f"{category.label} in {locality}").strip()[:120]
    complaint = str(payload.get("description") or "").strip()
    if len(complaint) < 20:
        complaint = _build_description(category, locality, severity, _clean_hint(description))

    tags = payload.get("tags") or []
    if not isinstance(tags, list):
        tags = []
    tags = [str(tag)[:40] for tag in tags][:5]

    return Classification(
        category=category,
        severity=severity,
        confidence=round(confidence, 2),
        title=title,
        description=complaint,
        tags=tags,
        engine=f"vlm:{settings.vlm_model}",
    )


def classify(
    image_bytes: bytes | None,
    filename: str | None,
    description: str | None,
    locality: str,
    categories: list[CategoryInfo],
) -> Classification:
    if settings.vlm_enabled:
        try:
            return _vlm(image_bytes, description, locality, categories)
        except Exception as exc:  # noqa: BLE001 - fall back rather than fail the request
            logger.warning("VLM classification failed, using heuristic: %s", exc)
            fallback = _heuristic(description, filename, locality, categories)
            fallback.notes = f"Vision model unavailable ({exc.__class__.__name__}); keyword fallback used."
            return fallback
    return _heuristic(description, filename, locality, categories)
