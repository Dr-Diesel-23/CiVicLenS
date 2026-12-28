from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

TEST_ROOT = Path(tempfile.mkdtemp(prefix="civiclens-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(TEST_ROOT / 'test.db').as_posix()}"
os.environ["MEDIA_DIR"] = str(TEST_ROOT / "media")
os.environ["SEED_DEMO"] = "false"
os.environ["AUTO_CREATE_TABLES"] = "true"
os.environ.pop("VLM_API_KEY", None)

# Keep tests offline and deterministic regardless of the developer's backend/.env.
os.environ["NOMINATIM_ENABLED"] = "false"
os.environ["TELEGRAM_MODE"] = "off"
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["VAPID_PUBLIC_KEY"] = ""
os.environ["VAPID_PRIVATE_KEY_B64"] = ""
os.environ["X_API_KEY"] = ""
os.environ["X_API_SECRET"] = ""
os.environ["X_ACCESS_TOKEN"] = ""
os.environ["X_ACCESS_TOKEN_SECRET"] = ""
os.environ["SENTRY_DSN"] = ""
os.environ["ALLOW_LEGACY_LOGIN"] = "true"
# Pin role codes and SMTP settings so rotated local .env values never break tests.
os.environ["AUTHORITY_ACCESS_CODE"] = "CIVIC-AUTH"
os.environ["ADMIN_ACCESS_CODE"] = "CIVIC-ADMIN"
os.environ["AUTH_SECRET"] = "test-secret-not-for-production"
os.environ["SMTP_HOST"] = ""
os.environ["SMTP_USERNAME"] = ""
os.environ["SMTP_PASSWORD"] = ""
os.environ["SMTP_FROM"] = ""
os.environ["DEPARTMENT_GRIEVANCE_EMAILS"] = (
    '{"bbmp": "grievance@bbmp.gov.in", "bescom": "grievance@bescom.karnataka.gov.in", '
    '"bwssb": "grievance@bwssb.karnataka.gov.in", "btp": "trafficpolice@btp.gov.in"}'
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client
