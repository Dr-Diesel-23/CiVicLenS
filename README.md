# CivicLens

AI-assisted community issue reporting and classification. Residents upload a photo of a
civic problem, CivicLens classifies it, drafts a formal complaint, routes it to the right
department, and tracks it through resolution.

Built for Bengaluru in this iteration: BBMP (roads, garbage, streetlights), BESCOM
(power), BWSSB (water), and BTP (traffic).

## Features

- **Photo-first reporting** — camera capture or file upload, with image preview.
- **AI classification + complaint drafting** — category, severity, confidence,
  department, and a ready-to-send description. Works with any OpenAI-compatible
  vision model; falls back to a deterministic keyword classifier when no key is set.
- **Department routing** — every category maps to an authority with an X handle,
  helpline, and official portal.
- **Tracking** — searchable report list, status flow
  (`Submitted → Acknowledged → In Progress → Resolved`), audit events, and
  one-tap "tag on X / open portal" actions.
- **Duplicate detection** — flags an existing open report of the same category within
  250 m when coordinates are attached.
- **Offline-safe demo** — if the API is unreachable the UI falls back to localStorage,
  so the prototype always runs.
- **Mobile-ready** — PWA manifest, geolocation, `capture="environment"` camera input.

## Stack

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript |
| API | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic |
| Database | PostgreSQL 16 (`postgis/postgis` image, ready for geo queries) |
| AI | OpenAI-compatible vision endpoint (Gemini/OpenRouter/vLLM) + keyword fallback |
| Uploads | Local disk under `backend/media`, served at `/media` (S3-swappable) |

## Repository layout

```
app/                  Next.js pages (single-page reporter + tracker)
lib/api.ts            Typed FastAPI client
lib/grievances.ts     Domain types, localStorage cache, API mapping
backend/app/          FastAPI application
  routers/            meta, reports, classify
  services/           classifier, storage, geo helpers
  models.py           SQLAlchemy schema
backend/alembic/      Migrations
backend/tests/        pytest suite (SQLite)
scripts/              Local Postgres + backend runners
docker-compose.yml    db + api + web
```

## Quickstart with Docker

```bash
docker compose up --build
```

- Web: http://localhost:3000
- API docs: http://localhost:8000/docs
- Postgres: `localhost:5432` (`civiclens` / `civiclens`)

## Quickstart on Windows without Docker

From `cmd.exe`, the one-command launcher handles Postgres, migrations, API, and web:

```bat
cd /d X:\CivicLens\civiclens
scripts\start-dev.cmd
```

Or run the pieces manually in three terminals:

```powershell
# 1) Project-local PostgreSQL on port 5433
powershell -ExecutionPolicy Bypass -File scripts\run-local-postgres.ps1

# 2) Backend: venv, deps, migrations, uvicorn
powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1
```

```powershell
# 3) Frontend (in a third terminal)
npm install
npm run dev
```

`scripts/dev-backend.ps1` creates `backend/.env` from `.env.example` on first run, which
points at `localhost:5433`. The API serves interactive docs at
http://localhost:8000/docs.

> If Windows Application Control blocks compiled DLLs, run the backend from a different
> drive/venv location (for example `%LOCALAPPDATA%\CivicLens\venv`) or disable Smart App
> Control for the dev machine.

## Configuration

Frontend `.env.local` (see `.env.example`):

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

Backend `.env` (see `backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://civiclens@localhost:5433/civiclens` | SQLAlchemy DSN |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Allowed browser origins |
| `MEDIA_DIR` | `media` | Upload directory |
| `MAX_UPLOAD_BYTES` | `8388608` | 8 MB image limit |
| `SEED_DEMO` | `true` | Insert demo reports on first boot |
| `VLM_API_KEY` | unset | Enables vision classification |
| `VLM_BASE_URL` | Gemini OpenAI-compatible URL | Any OpenAI-compatible API |
| `VLM_MODEL` | `gemini-2.0-flash` | Vision model name |

### Enabling real image classification

Set `VLM_API_KEY` (and optionally `VLM_BASE_URL` / `VLM_MODEL`) in `backend/.env`, then
restart the API. The classifier asks the model for strict JSON and validates it before
use; any failure falls back to the keyword classifier. The UI shows which engine ran and
the confidence score.

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Liveness + classifier mode |
| `GET` | `/api/meta` | Departments, categories, localities, statuses |
| `GET` | `/api/reports` | List/filter by `status`, `q`, `limit`, `offset` |
| `POST` | `/api/reports` | Multipart create (fields + optional `image`) |
| `GET` | `/api/reports/{id}` | Single report |
| `PATCH` | `/api/reports/{id}/status` | Set or advance status, logs an event |
| `PATCH` | `/api/reports/{id}/actions` | Mark X tag / portal submission |
| `POST` | `/api/classify` | Multipart image and/or text → structured suggestion |

Example:

```bash
curl -X POST http://localhost:8000/api/reports \
  -F category_id=potholes \
  -F locality=Koramangala \
  -F description="Deep pothole near the school" \
  -F reporter_name="Ananya" \
  -F image=@photo.jpg
```

## Database

Four tables: `departments`, `categories`, `reports`, `status_events`. `reports` stores
the image URL/hash, AI suggestion metadata, coordinates, authority remark, and action
flags; `status_events` is the audit trail. Migrations live in `backend/alembic/versions`.

```bash
cd backend
.venv\Scripts\python.exe -m alembic upgrade head
```

## Tests

```bash
cd backend
.venv\Scripts\python.exe -m pytest        # 6 API tests, SQLite
cd ..
node .\node_modules\typescript\bin\tsc --noEmit
npm run build
```

## Roadmap

- Real authority integration (email/WhatsApp/portal APIs) and an authority dashboard.
- Object storage (S3/R2/MinIO) with presigned uploads and image moderation.
- PostGIS spatial index + clustering for duplicates and heatmaps.
- Auth (phone OTP), reporter profiles, notifications, and SLA escalation.
- Kannada/Hindi localisation and offline upload queue.
- Model evaluation harness comparing the VLM against the keyword baseline.
