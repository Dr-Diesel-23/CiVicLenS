from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, SessionLocal, engine
from .routers import auth, classify, meta, reports
from .seed import seed_demo_reports, seed_reference_data

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("civiclens")

settings.media_dir.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        seed_reference_data(db)
        if settings.seed_demo:
            seed_demo_reports(db)

    logger.info("CivicLens API ready (vlm=%s)", "on" if settings.vlm_enabled else "off")
    yield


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
app.include_router(reports.router)
app.include_router(classify.router)

app.mount("/media", StaticFiles(directory=settings.media_dir), name="media")


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
        "classifier": "vlm" if settings.vlm_enabled else "heuristic",
    }
