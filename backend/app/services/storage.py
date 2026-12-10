from __future__ import annotations

import hashlib
import uuid
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from ..config import settings

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

MAGIC_SIGNATURES = (
    (b"\xff\xd8\xff", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", ".png"),
)

MAX_IMAGE_BYTES = settings.max_upload_bytes
MAX_IMAGE_PIXELS = 40_000_000
REPORT_DIR = settings.media_dir / "reports"


def _detect_extension(data: bytes, declared_type: str | None) -> str | None:
    for signature, extension in MAGIC_SIGNATURES:
        if data.startswith(signature):
            return extension
    if len(data) > 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return ALLOWED_TYPES.get(declared_type or "")


def _sanitize_image(data: bytes, extension: str) -> bytes:
    """Re-encode an upload, applying orientation and removing all metadata."""
    try:
        with Image.open(BytesIO(data)) as source:
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions are too large (over 40 megapixels).",
                )
            image = ImageOps.exif_transpose(source)
            image.info = {}
            output = BytesIO()

            if extension == ".jpg":
                if image.mode in {"RGBA", "LA"}:
                    background = Image.new("RGB", image.size, (255, 255, 255))
                    background.paste(image, mask=image.getchannel("A"))
                    image = background
                else:
                    image = image.convert("RGB")
                image.save(output, format="JPEG", quality=90, optimize=True)
            elif extension == ".png":
                if image.mode not in {"RGB", "RGBA"}:
                    image = image.convert("RGBA" if "A" in image.mode else "RGB")
                image.save(output, format="PNG", optimize=True)
            else:
                image = image.convert("RGB")
                image.save(output, format="WEBP", quality=90, method=6)

            return output.getvalue()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=415,
            detail="That file is not a valid JPEG, PNG, or WebP image.",
        ) from exc


async def save_report_image(image: UploadFile) -> tuple[str, str]:
    """Persist a sanitized uploaded image and return ``(public_url, sha256)``."""

    data = await image.read(MAX_IMAGE_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Image exceeds the {MAX_IMAGE_BYTES // (1024 * 1024)} MB limit.",
        )

    extension = _detect_extension(data, image.content_type)
    if extension is None:
        raise HTTPException(
            status_code=415,
            detail="Unsupported image format. Use JPEG, PNG, or WebP.",
        )

    data = _sanitize_image(data, extension)

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{extension}"
    destination = REPORT_DIR / filename
    destination.write_bytes(data)

    return f"/media/reports/{filename}", hashlib.sha256(data).hexdigest()


def delete_report_image(public_url: str | None) -> None:
    if not public_url or not public_url.startswith("/media/reports/"):
        return
    filename = Path(public_url).name
    target = REPORT_DIR / filename
    try:
        target.unlink(missing_ok=True)
    except OSError:
        pass
