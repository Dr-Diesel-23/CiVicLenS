from __future__ import annotations

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, SessionLocal, engine
from .routers import admin, alerts, auth, classify, geo, meta, reports, social
from .seed import seed_demo_reports, seed_reference_data
from .services.telegram import poll_updates

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("civiclens")

if settings.sentry_dsn:
    import sentry_sdk

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.environment,
        traces_sample_rate=settings.sentry_traces_sample_rate,
        send_default_pii=False,
    )

settings.media_dir.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        seed_reference_data(db)
        if settings.seed_demo:
            seed_demo_reports(db)

    poll_task: asyncio.Task | None = None
    if settings.telegram_enabled and settings.telegram_mode == "polling":
        poll_task = asyncio.create_task(poll_updates())

    logger.info(
        "CivicLens API ready (vlm=%s, geocode=%s, wards=%s, telegram=%s, push=%s, x=%s)",
        "on" if settings.vlm_enabled else "off",
        "on" if settings.nominatim_enabled else "off",
        "on" if settings.wards_enabled else "off",
        "on" if settings.telegram_enabled else "off",
        "on" if settings.web_push_enabled else "off",
        "on" if settings.x_enabled else "off",
    )
    try:
        yield
    finally:
        if poll_task is not None:
            poll_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await poll_task



app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Community issue reporting, AI classification, and tracking API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(meta.router)
app.include_router(auth.router)
app.include_router(geo.router)
app.include_router(alerts.router)
app.include_router(reports.router)
app.include_router(social.router)
app.include_router(classify.router)
app.include_router(admin.router)

app.mount("/media", StaticFiles(directory=settings.media_dir), name="media")


@app.get("/api/health", tags=["health"])
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
        "classifier": "vlm" if settings.vlm_enabled else "heuristic",
        "integrations": {
            "reverse_geocoding": settings.nominatim_enabled,
            "ward_lookup": settings.wards_enabled,
            "telegram": settings.telegram_enabled,
            "web_push": settings.web_push_enabled,
            "x_posting": settings.x_enabled,
            "email_dispatch": settings.email_enabled,
        },
    }
