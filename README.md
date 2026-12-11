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
- **Demo auth & My reports** — sign in with a name and phone number (no OTP in this
  prototype), keep reports under your account, and filter to your own history.
- **Map & location** — drop or drag a pin on an OpenStreetMap picker, attach GPS
  coordinates, auto-detect the nearest covered ward, and resolve a human-readable street
  address through a cached Nominatim proxy.
- **Status alerts** — connect a Telegram bot or enable Web Push to get a message when an
  authority acknowledges, starts, or resolves one of your reports.
- **Authority console** — department-scoped queue with open/overdue counts, SLA
  badges, inline remarks, and real status updates.
- **Tracking** — searchable report list, status flow
  (`Submitted → Acknowledged → In Progress → Resolved`), audit events, and
  one-tap "tag on X / open portal" actions. With X API keys configured, the app can also
  post the complaint directly from the server, with the intent link as a fallback.
- **Observability** — optional Sentry error monitoring (API + Next.js) and privacy-friendly
  PostHog/Plausible product analytics, all disabled unless keys are present.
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
frontend/             Next.js app
  app/                Pages (reporter, tracker, authority console)
  components/         Map picker, report cards, auth dialog, authority queue, alerts panel
  lib/api.ts          Typed FastAPI client
  lib/analytics.ts    PostHog + optional Plausible wrapper (no-op without keys)
  lib/push.ts         Web Push subscription helpers
  lib/session.ts      Auth token + user storage
  lib/grievances.ts   Domain types, localStorage cache, API mapping
  lib/ui.ts           Status/SLA badges and formatting helpers
  instrumentation*.ts Sentry + analytics client/server startup
  public/sw.js        Service worker for Web Push notifications
backend/app/          FastAPI application
  routers/            meta, auth, reports, classify, geo, alerts, social
  services/           classifier, auth, otp, storage, geo, geocode, telegram, push, X
  models.py           SQLAlchemy schema
backend/tests/        pytest suite (SQLite)
database/alembic/     Migrations
database/.pgdata/     Local PostgreSQL data (git-ignored)
scripts/              Local Postgres, backend, and full-stack runners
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
cd frontend
npm install
npm run dev
```

`scripts/dev-backend.ps1` creates `backend/.env` from `.env.example` on first run, which
points at `localhost:5433`. The API serves interactive docs at
http://localhost:8000/docs.

> If Windows Application Control blocks compiled DLLs, run the backend from a different
> drive/venv location (for example `%LOCALAPPDATA%\CivicLens\venv`) or disable Smart App
> Control for the dev machine.

## Registration and sign-in

Authentication is passwordless and uses a one-time code:

1. **New users register** with a full name + mobile number. The number is validated
   (real Indian mobile format, or E.164 with a country code), then the account is created
   after the code is verified.
2. **Returning users** enter only their mobile number; the name field is not shown and the
   stored name is reused.

In local/demo mode (`OTP_DELIVERY=console`) the code is printed to the API log and shown in
the sign-in dialog. **No SMS is sent in this mode** — that is why the dialog says “Demo mode”.

### Sending real OTP SMS

Pick one provider, add its keys to `backend/.env`, then restart the API (the backend reads
`.env` at startup):

**Fast2SMS (India, easiest for this demo)**

```env
OTP_DELIVERY=fast2sms
FAST2SMS_API_KEY=your-key-from-fast2sms-dashboard
FAST2SMS_ROUTE=otp
FAST2SMS_SENDER_ID=
# Optional, for the newer /dev/otp/send OTP API:
FAST2SMS_OTP_ID=
FAST2SMS_VARIABLES_VALUES=
```

Create an account at <https://www.fast2sms.com>, open **Dev API**, and copy the key. The OTP
route needs a little credit and may require DLT/website verification for production traffic.
If you create an OTP template in Fast2SMS, put its ID in `FAST2SMS_OTP_ID`; CivicLens will send
your generated code through that template. Set `FAST2SMS_ROUTE=q` to send a plain-text
Quick SMS instead.

**Twilio (international)**

```env
OTP_DELIVERY=twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM_NUMBER=+91...
```

Verify the destination number in the Twilio console when using a trial account. On failure
the API returns an error instead of silently pretending the code was sent.

| Role | How to sign in | What it unlocks |
|---|---|---|
| Citizen | **Sign in → Citizen**, mobile number, enter the OTP (new numbers also ask for a name) | My reports, report ownership |
| Authority | **Sign in → Authority**, pick a department, code `CIVIC-AUTH`, mobile number, OTP | Department queue, SLA/overdue view, status updates |

The authority code is configurable with `AUTHORITY_ACCESS_CODE`. It is **not shown in
the UI** — share it only with evaluators/authority users. Citizens never see the
Authority tab; the API also rejects status changes from non-authority or
wrong-department accounts. Signed-in reports are attached to the account; anonymous
reports remain trackable by tracking number.

## Configuration

Frontend `.env.local` (see `frontend/.env.example`):

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000

# Optional analytics and error monitoring
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
NEXT_PUBLIC_PLAUSIBLE_DOMAIN=
NEXT_PUBLIC_SENTRY_DSN=
NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0
```

Backend `.env` (see `backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://civiclens@localhost:5433/civiclens` | SQLAlchemy DSN |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Allowed browser origins |
| `MEDIA_DIR` | `media` | Upload directory |
| `MAX_UPLOAD_BYTES` | `8388608` | 8 MB image limit |
| `SEED_DEMO` | `true` | Insert demo reports on first boot |
| `AUTHORITY_ACCESS_CODE` | `CIVIC-AUTH` | Shared code required for authority sign-in |
| `ALLOW_LEGACY_LOGIN` | `false` | Re-enable the old passwordless `/api/auth/login` endpoint |
| `AUTH_TOKEN_TTL_DAYS` | `30` | Demo bearer-token lifetime |
| `AUTH_SECRET` | `change-this-demo-secret` | HMAC secret for tokens and OTP hashes — change before deploying |
| `OTP_DELIVERY` | `console` | `console` (log/show code) or `fast2sms` / `twilio` (real SMS) |
| `OTP_DEBUG_RETURN` | `true` | Return the code to the browser in non-production console mode |
| `OTP_TTL_SECONDS` | `300` | OTP validity |
| `OTP_RESEND_SECONDS` | `30` | Minimum wait between code requests |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong-code attempts before the challenge is locked |
| `OTP_MAX_PER_HOUR` | `6` | Codes per phone per hour |
| `FAST2SMS_API_KEY` | unset | Fast2SMS key when `OTP_DELIVERY=fast2sms` |
| `FAST2SMS_SENDER_ID` | unset | Optional Fast2SMS sender ID |
| `FAST2SMS_ROUTE` | `otp` | Fast2SMS route (`otp` or `q`) |
| `FAST2SMS_OTP_ID` | unset | Optional Fast2SMS OTP template ID (`/dev/otp/send`) |
| `FAST2SMS_VARIABLES_VALUES` | unset | Optional template variables, e.g. `{otp}` |
| `TWILIO_ACCOUNT_SID` | unset | Twilio credentials when `OTP_DELIVERY=twilio` |
| `TWILIO_AUTH_TOKEN` | unset | Twilio auth token |
| `TWILIO_FROM_NUMBER` | unset | Twilio sender number |
| `TWILIO_MESSAGING_SERVICE_SID` | unset | Optional Twilio messaging service |
| `VLM_API_KEY` | unset | Enables vision classification |
| `VLM_BASE_URL` | Gemini OpenAI-compatible URL | Any OpenAI-compatible API |
| `VLM_MODEL` | `gemini-2.0-flash` | Vision model name |
| `NOMINATIM_ENABLED` | `true` | Reverse geocoding on/off |
| `NOMINATIM_USER_AGENT` | CivicLens URL | Required identification for Nominatim |
| `NOMINATIM_MIN_INTERVAL_SECONDS` | `1.1` | Outbound rate limit (~1 req/sec) |
| `TELEGRAM_BOT_TOKEN` | unset | Enables Telegram status alerts |
| `TELEGRAM_BOT_USERNAME` | unset | Optional; avoids a `getMe` call |
| `TELEGRAM_MODE` | `polling` | `polling`, `webhook`, or `off` |
| `TELEGRAM_WEBHOOK_SECRET` | unset | Validates Telegram's secret header in webhook mode |
| `VAPID_PUBLIC_KEY` | unset | Web Push public key |
| `VAPID_PRIVATE_KEY_B64` | unset | Base64 PEM of the Web Push private key |
| `VAPID_SUBJECT` | `mailto:civiclens@example.com` | VAPID contact |
| `X_API_KEY` | unset | X OAuth 1.0a consumer key |
| `X_API_SECRET` | unset | X OAuth 1.0a consumer secret |
| `X_ACCESS_TOKEN` | unset | X user access token (write permission) |
| `X_ACCESS_TOKEN_SECRET` | unset | X user access token secret |
| `SENTRY_DSN` | unset | API error monitoring |

### Enabling real image classification

Set `VLM_API_KEY` (and optionally `VLM_BASE_URL` / `VLM_MODEL`) in `backend/.env`, then
restart the API. The classifier asks the model for strict JSON and validates it before
use; any failure falls back to the keyword classifier. The UI shows which engine ran and
the confidence score.

Without a vision model, the API still suggests a category from whole-word keyword matches.
The response includes the matched `evidence` and a deliberately modest confidence (40–62%),
so the UI labels it **Keyword suggestion** rather than presenting it as AI output. When no
keywords match, confidence drops to 20%, the evidence list is empty, and **Apply to form**
stays disabled until the citizen adds a description or picks a category.

## Integrations

Every integration is optional and degrades gracefully. The API marks which ones are live
in `GET /api/health` and `GET /api/meta` (`integrations`), and the UI hides or explains
controls that the server cannot serve.

### Reverse geocoding (Nominatim)

Works with no key. The browser calls `GET /api/geo/reverse?lat=&lng=`; FastAPI identifies
itself with `NOMINATIM_USER_AGENT`, waits at least 1.1 seconds between outbound calls, and
stores each result in the `geocode_cache` table keyed to ~11 m precision. The address is
shown under the map pin, and its suburb/neighbourhood is used to select the locality
automatically. If geocoding is unavailable, the UI falls back to the nearest known
locality and says so. Set `NOMINATIM_ENABLED=false` to disable the feature and skip the UI
panel.

### Telegram alerts

1. In Telegram, message `@BotFather` and run `/newbot`; copy the bot token.
2. Set `TELEGRAM_BOT_TOKEN` (and optionally `TELEGRAM_BOT_USERNAME`) in `backend/.env`,
   then restart the API.
3. Sign in as a citizen → **My reports** → **Status alerts** → **Connect Telegram**.
4. Press **Start** in the bot; the API confirms the chat and from then on sends a message
   whenever that reporter's report changes status. `/stop` disconnects.

`TELEGRAM_MODE=polling` is the default and works on localhost. On a public deployment,
set `TELEGRAM_MODE=webhook`, configure `TELEGRAM_WEBHOOK_SECRET`, and point Telegram at
`https://your-api.example.com/api/telegram/webhook` (the secret is sent in
`X-Telegram-Bot-Api-Secret-Token`).

### Web Push

```powershell
cd backend
.venv\Scripts\python.exe scripts\generate-vapid-keys.py
```

Paste both printed lines into `backend/.env` and restart the API. Sign in → **My reports**
→ **Status alerts** → **Enable on this device**, then use **Send test**. Subscriptions are
stored per user/device in `push_subscriptions`; expired endpoints are pruned
automatically. Browsers require localhost or HTTPS, and the user must grant notification
permission.

### X / Twitter posting

The default experience is a pre-filled intent link that opens X in a new tab. To allow
direct posting from CivicLens:

1. Create an app at [developer.x.com](https://developer.x.com) with **read and write**
   permission and OAuth 1.0a user context.
2. Put `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, and `X_ACCESS_TOKEN_SECRET` in
   `backend/.env` and restart the API.
3. Sign in as the reporter and use **Post to X from CivicLens** on the confirmation card.

The four credentials stay server-side; the browser only calls
`POST /api/reports/{id}/tweet`. Posting is idempotent per report (the stored post ID is
returned instead of tweeting twice). X's API requires a paid tier for write access; without
keys the endpoint returns 503 and the intent link remains available.

### Sentry

- **API:** set `SENTRY_DSN` in `backend/.env`; FastAPI initializes Sentry before serving.
- **Web:** set `NEXT_PUBLIC_SENTRY_DSN` for the browser and `SENTRY_DSN` for Next.js
  server/edge instrumentation. When a DSN is present, `next.config.ts` wraps the build with
  `withSentryConfig`; source-map upload stays disabled by default for a simple demo.
- `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` / `SENTRY_TRACES_SAMPLE_RATE` default to `0`.

### PostHog / Plausible

Set `NEXT_PUBLIC_POSTHOG_KEY` (and optionally `NEXT_PUBLIC_POSTHOG_HOST`) to send product
events (report submitted, AI suggestion used, sign-in, status update, alert enablement,
X post). Session recording and autocapture are off. Plausible is supported instead of or
alongside PostHog: set `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` and the official script is injected.
Both are no-ops when unconfigured, and analytics failures never block the app.

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Liveness, classifier mode, live integrations |
| `GET` | `/api/meta` | Departments, categories, localities, statuses, integrations |
| `POST` | `/api/auth/otp/request` | Send a code. New numbers require `name`; existing numbers only need `phone`. Authority requests also need `authority_code` + `department_id`. |
| `POST` | `/api/auth/otp/verify` | Verify the one-time code → bearer token |
| `POST` | `/api/auth/login` | Legacy passwordless sign-in (only when `ALLOW_LEGACY_LOGIN=true`) |
| `GET` | `/api/auth/me` | Current user from `Authorization: Bearer <token>` |
| `POST` | `/api/auth/logout` | Client-side sign-out acknowledgement |
| `GET` | `/api/geo/reverse` | Cached Nominatim reverse geocode (`lat`, `lng`) |
| `GET` | `/api/telegram/status` | Telegram link state for the signed-in user |
| `POST` | `/api/telegram/link` | Create a short-lived Telegram deep-link/code |
| `DELETE` | `/api/telegram/link` | Disconnect Telegram |
| `POST` | `/api/telegram/webhook` | Telegram updates (secret-header protected in webhook mode) |
| `GET` | `/api/push/public-key` | VAPID public key for the browser |
| `POST` | `/api/push/subscribe` | Store a Web Push subscription |
| `DELETE` | `/api/push/subscribe?endpoint=` | Remove a subscription |
| `POST` | `/api/push/test` | Send a test push to the signed-in user's devices |
| `GET` | `/api/reports` | List/filter by `status`, `q`, `mine`, `department_id`, `overdue`, `limit`, `offset` |
| `POST` | `/api/reports` | Multipart create (fields + optional `image`, `address`) |
| `GET` | `/api/reports/{id}` | Single report |
| `PATCH` | `/api/reports/{id}/status` | Authority-only: set/advance status within your department |
| `PATCH` | `/api/reports/{id}/actions` | Mark X tag / portal submission |
| `POST` | `/api/reports/{id}/tweet` | Reporter-only: post to X when credentials are configured |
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

Eight tables: `departments`, `categories`, `reports`, `status_events`, `users`,
`push_subscriptions`, `geocode_cache`, and `otp_challenges`. `reports` stores the image URL/hash, AI
suggestion metadata, coordinates, street address, authority remark, optional `user_id`
owner, action flags, and X post metadata; `status_events` is the audit trail.
`users` also holds Telegram link state, `push_subscriptions` holds one row per device,
`geocode_cache` caches Nominatim responses, and `otp_challenges` holds hashed, expiring
one-time codes. SLA targets are derived per category
(water/power 24h, traffic 12h, garbage 48h, potholes/streetlight 72h). Migrations live in
`database/alembic/versions`.

```bash
cd backend
.venv\Scripts\python.exe -m alembic -c ..\database\alembic.ini upgrade head
```

## Tests

```bash
cd backend
.venv\Scripts\python.exe -m pytest        # 24 API tests, SQLite
cd ..\frontend
node .\node_modules\typescript\bin\tsc --noEmit
npm run build
```

## Roadmap

- Real authority integration (email/WhatsApp/portal APIs) and production SMS/email OTP delivery.
- Object storage (S3/R2/MinIO) with presigned uploads and image moderation.
- PostGIS spatial index + clustering for duplicates and heatmaps.
- SLA escalation jobs plus email/WhatsApp notification channels.
- Kannada/Hindi localisation and offline upload queue.
- Model evaluation harness comparing the VLM against the keyword baseline.
