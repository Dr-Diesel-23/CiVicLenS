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
  vision model; falls back to a deterministic, evidence-based keyword classifier when
  no key is set. Keyword results show the matched words and a modest confidence.
- **Department routing** — every category maps to an authority with an X handle,
  helpline, and official portal. Waterlogging is its own BBMP category, separate from
  traffic signals (BTP).
- **OTP auth & My reports** — passwordless mobile-number sign-in with a one-time code
  (console demo mode by default; Fast2SMS/Twilio adapters are wired but dormant). Keep
  reports under your account and filter to your own history.
- **Multilingual UI** — English, ಕನ್ನಡ (Kannada), and हिंदी (Hindi) with a language
  switcher; the choice is remembered in the browser.
- **Map & location** — drop or drag a pin on an OpenStreetMap picker, attach GPS
  coordinates, resolve the **exact BBMP ward** from bundled ward polygons (200 wards),
  and resolve a human-readable street address and locality through a cached Nominatim
  proxy. The address-derived locality is preferred over the nearest-locality fallback.
- **Status alerts** — connect a Telegram bot or enable Web Push to get a message when an
  authority acknowledges, starts, or resolves one of your reports.
- **Email dispatch (dormant until configured)** — the server can email a complaint,
  including the attached report photo, to the department's grievance inbox over SMTP,
  and records whether/when it was sent. Disabled by default; when SMTP is missing the
  button redirects to Gmail compose with the complaint pre-filled.
- **Authority console** — department-scoped queue with open/overdue counts, SLA
  badges, inline remarks, and real status updates.
- **Admin portal** — a separate `admin` role signs in with the admin access code and
  gets a console with dashboard stats, full-text search and filters over every report
  (with unmasked reporter names), single/bulk/by-status/delete-all report deletion
  (photos removed from disk too), and user management for non-admin accounts.
- **Tracking** — searchable report list, status flow
  (`Submitted → Acknowledged → In Progress → Resolved`), audit events, and
  one-tap "Post on X" / "open portal" actions. "Post on X" opens X's compose page
  (`x.com/intent/post`) pre-filled with the complaint so the citizen posts from their
  own account; CivicLens does not post to X directly. The legacy server-side posting
  endpoint is dormant and unused by the UI. Opening the X compose page or a department
  portal never marks a report as tagged or sent; those flags stay false unless set
  explicitly through the API (or by a real X API post when configured).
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
  app/                Pages (reporter, tracker, authority console, admin console)
  components/         Map picker, report cards, auth dialog, authority queue,
                      AdminConsole, LanguageSwitcher, alerts panel
  lib/api.ts          Typed FastAPI client
  lib/analytics.ts    PostHog + optional Plausible wrapper (no-op without keys)
  lib/i18n.tsx        EN / ಕನ್ನಡ / हिंदी dictionaries and language provider
  lib/push.ts         Web Push subscription helpers
  lib/session.ts      Auth token + user storage
  lib/grievances.ts   Domain types, localStorage cache, API mapping
  lib/ui.ts           Status/SLA badges and formatting helpers
  instrumentation*.ts Sentry + analytics client/server startup
  public/sw.js        Service worker for Web Push notifications
backend/app/          FastAPI application
  data/               bbmp_wards.geojson (200 BBMP ward polygons, WGS84)
  routers/            meta, auth, reports, classify, geo, alerts, social, admin
  services/           classifier, auth, otp, storage, geo, geocode, wards,
                      email_dispatch, privacy, telegram, push, X
  models.py           SQLAlchemy schema
backend/tests/        pytest suite (SQLite)
database/alembic/     Migrations
database/.pgdata/     Local PostgreSQL data (git-ignored)
scripts/              Local Postgres, backend, and full-stack runners
docs/                 Project report (HTML + PDF)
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
| Authority | **Sign in → Authority**, pick a department, code from `AUTHORITY_ACCESS_CODE` in `backend/.env`, mobile number, OTP | Department queue, SLA/overdue view, status updates |
| Admin | **Sign in → 🛡️ Admin**, code from `ADMIN_ACCESS_CODE` in `backend/.env`, mobile number, OTP | Admin portal: stats, all reports, report deletion, user management |

The authority and admin codes are configurable with `AUTHORITY_ACCESS_CODE` and
`ADMIN_ACCESS_CODE`. They are **not shown in the UI** — share them only with
evaluators/authority/admin users, and change them from the demo defaults before any
real deployment. A role is resolved server-side from the code plus department; a
department id alone can never elevate an account. Citizens never see the Authority or
Admin tabs; the API rejects status changes from non-authority or wrong-department
accounts and rejects every `/api/admin/*` call from non-admin accounts. Admin accounts
have no department. Signed-in reports are attached to the account; anonymous reports
remain trackable by tracking number.

### Admin portal

Sign in through the **🛡️ Admin** tab (any mobile number + `ADMIN_ACCESS_CODE` + OTP) and
an **🛡️ Admin** tab appears next to the normal tabs:

- **Overview** — total reports, counts by status and department, emailed reports, users
  by role, departments, categories.
- **Reports** — search (tracking number, locality, ward, reporter, description), filter
  by status / department / emailed, and see reporter names and photos without masking.
  Delete a single report (its uploaded photo is removed from disk), delete selected
  reports, delete every report with a given status, or delete all reports. Every
  selection/bulk delete asks for confirmation.
- **Users** — search/filter by role, see each account's report count, and delete
  citizen/authority accounts. Their reports are kept but unlinked from the account and
  their push subscriptions are removed. You cannot delete your own account or another
  admin account.

Deletion is permanent. There is no audit log for admin deletions yet (see Roadmap).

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
| `AUTHORITY_ACCESS_CODE` | `CIVIC-AUTH` | Shared code required for authority sign-in (override in `.env` before deploying) |
| `ADMIN_ACCESS_CODE` | `CIVIC-ADMIN` | Shared code required for admin sign-in (override in `.env` before deploying) |
| `ALLOW_LEGACY_LOGIN` | `false` | Re-enable the old passwordless `/api/auth/login` endpoint |
| `AUTH_TOKEN_TTL_DAYS` | `30` | Demo bearer-token lifetime |
| `AUTH_SECRET` | `civiclens-dev-secret-change-me` | HMAC secret for tokens and OTP hashes - set a random value in `.env` (e.g. `secrets.token_urlsafe(48)`) before deploying |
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
| `X_API_KEY` | unset | X OAuth 1.0a consumer key (legacy direct posting; dormant) |
| `X_API_SECRET` | unset | X OAuth 1.0a consumer secret |
| `X_ACCESS_TOKEN` | unset | X user access token (write permission) |
| `X_ACCESS_TOKEN_SECRET` | unset | X user access token secret |
| `SMTP_HOST` | unset | SMTP server host; setting it (with the fields below) enables email dispatch |
| `SMTP_PORT` | `587` | SMTP port (`starttls` is used) |
| `SMTP_USERNAME` | unset | SMTP login |
| `SMTP_PASSWORD` | unset | SMTP password / app password |
| `SMTP_FROM` | unset | From address for complaint emails |
| `SMTP_FROM_NAME` | `CivicLens` | Display name on complaint emails |
| `DEPARTMENT_GRIEVANCE_EMAILS` | `config.py` defaults | Optional JSON map overriding per-department grievance inboxes, e.g. `{"bbmp": "comm@bbmp.gov.in"}` |
| `SENTRY_DSN` | unset | API error monitoring |

The default `department_grievance_emails` map in `backend/app/config.py` contains
**placeholder** addresses (`grievance@bbmp.gov.in`, etc.). Verify real department
grievance inboxes before turning on SMTP.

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

### BBMP ward lookup

`backend/app/data/bbmp_wards.geojson` bundles 200 BBMP ward polygons (WGS84). When a
pin is placed, the browser calls `GET /api/geo/ward?lat=&lng=` and the API returns the
ward number, ward name, zone, assembly constituency, and a suggested locality. The
report form stores `ward_no` and `ward_name` with the report, and the citizen can
override the suggested locality. Points outside BBMP limits return 404 and the UI falls
back to locality-only detection. Set `WARDS_GEOJSON_PATH` to point at a newer
delimitation file.

### X / Twitter posting

"Post on X" is a **redirect to X's own compose page**:

```
https://x.com/intent/post?text=<pre-filled complaint>
```

The citizen reviews and posts the complaint from their own X account in a new tab.
CivicLens does not hold X credentials for the normal flow and does not post on the
citizen's behalf.

The older direct server-side posting (`POST /api/reports/{id}/tweet`, using
`X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`) is still in the
codebase but **dormant and not used by the UI**; without keys it returns 503. Leave the
X settings empty unless you deliberately want to revive that endpoint.

### Email dispatch (dormant by default)

The server can send a formal complaint email to the owning department's grievance
inbox, with the sanitized report photo attached when it is stored locally. It is **off
until SMTP is configured**; by default the button falls back to a Gmail compose link
(`https://mail.google.com/mail/?view=cm&fs=1&to=...&su=...&body=...`) that opens in
the browser with the complaint pre-filled (the server sends nothing in that mode).

1. Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM` in
   `backend/.env` (an app password works for Gmail; a transactional provider is better
   for production). For example:

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USERNAME=your-account@gmail.com
   SMTP_PASSWORD=your-app-password
   SMTP_FROM=your-account@gmail.com
   ```

2. Replace the **placeholder** addresses in `department_grievance_emails` in
   `backend/app/config.py` with verified grievance inboxes (or override the whole map
   with a JSON `DEPARTMENT_GRIEVANCE_EMAILS` value in `.env`). `comm@bbmp.gov.in` is
   used by other civic projects for BBMP but should be verified before use.
3. Restart the API. `GET /api/health` and `GET /api/meta` then report
   `email_dispatch: true`.

The Email button (available on a report and from the authority console) calls
`POST /api/reports/{id}/dispatch-email`, which returns `{sent, reason, detail, compose_url}`.
A report can be emailed once: `sent: true` sets `email_sent` / `email_sent_at`, and
later calls return `reason: already_sent`. If SMTP is missing the reason is
`email_not_configured` and the response also carries `compose_url`, a Gmail compose URL
addressed to the department inbox, with the subject and body pre-filled from the
complaint (the public endpoint masks the reporter name in that body). The UI redirects
the browser to Gmail compose, where the citizen reviews the draft and presses Send;
nothing is sent by the server and `email_sent` stays false. If the department has no address the reason is
`no_department_email`. The SMTP email includes tracking number, department, category,
locality/ward, status, coordinates with a map link, address, description, and AI
classification, with `Reply-To` set to `SMTP_FROM`.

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
| `POST` | `/api/auth/otp/request` | Send a code. New numbers require `name`; existing numbers only need `phone`. Authority requests also need `authority_code` + `department_id`; admin requests need `admin_code`. |
| `POST` | `/api/auth/otp/verify` | Verify the one-time code → bearer token |
| `POST` | `/api/auth/login` | Legacy passwordless sign-in (only when `ALLOW_LEGACY_LOGIN=true`; also accepts `authority_code` / `admin_code`) |
| `GET` | `/api/auth/me` | Current user from `Authorization: Bearer <token>` |
| `POST` | `/api/auth/logout` | Client-side sign-out acknowledgement |
| `GET` | `/api/geo/reverse` | Cached Nominatim reverse geocode (`lat`, `lng`) |
| `GET` | `/api/geo/ward` | Resolve a pin to its BBMP ward (`lat`, `lng`) using bundled polygons |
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
| `PATCH` | `/api/reports/{id}/actions` | Set X-tag / portal flags (the UI never sets them on link clicks) |
| `POST` | `/api/reports/{id}/dispatch-email` | Email the complaint to the department inbox (SMTP); returns `{sent, reason, detail, compose_url}` (`compose_url` is the Gmail compose fallback when SMTP is not configured) |
| `POST` | `/api/reports/{id}/tweet` | Legacy direct X posting (dormant; UI redirects to X's compose page instead) |
| `POST` | `/api/classify` | Multipart image and/or text → structured suggestion |
| `GET` | `/api/admin/stats` | Admin: totals, reports by status/department, emailed count, users by role |
| `GET` | `/api/admin/reports` | Admin: all reports; filters `status`, `department_id`, `q`, `emailed`, `limit`, `offset` |
| `DELETE` | `/api/admin/reports/{id}` | Admin: delete one report and its uploaded photo |
| `POST` | `/api/admin/reports/bulk-delete` | Admin: delete `selected` ids, a `status` bucket, or `all`; bulk scopes require `confirm: true` |
| `GET` | `/api/admin/users` | Admin: users with report counts; filters `q`, `role` |
| `DELETE` | `/api/admin/users/{id}` | Admin: delete a citizen/authority account (not self, not admins); reports are unlinked |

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
suggestion metadata, coordinates, street address, BBMP ward fields (`ward_no`,
`ward_name`), authority remark, optional `user_id` owner, action flags, email dispatch
state (`email_sent`, `email_sent_at`), and legacy X post metadata; `status_events` is
the audit trail. `users` holds the role (`citizen`, `authority`, or `admin`),
department (for authority accounts), and Telegram link state; `push_subscriptions`
holds one row per device, `geocode_cache` caches Nominatim responses, and
`otp_challenges` holds hashed, expiring one-time codes together with the requested
role. SLA targets are derived per category (water/power 24h, traffic/waterlogging 12h,
garbage 48h, potholes/streetlight 72h). Migrations live in
`database/alembic/versions`; the latest two add ward fields and email dispatch fields.

```bash
cd backend
.venv\Scripts\python.exe -m alembic -c ..\database\alembic.ini upgrade head
```

## Tests

```bash
cd backend
.venv\Scripts\python.exe -m pytest -q -k "not expired"   # 32 API tests, SQLite (skips the ~5 min expiry test)
cd ..\frontend
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\eslint\bin\eslint.js .
npm run build
```

## Roadmap

- Verify real department grievance inboxes and enable SMTP email dispatch in production.
- Real authority portal integration (only where official APIs exist; no scraping bots) and
  production SMS/email OTP delivery.
- Object storage (S3/R2/MinIO) with presigned uploads and image moderation.
- PostGIS spatial index + clustering for duplicates and heatmaps.
- SLA escalation jobs plus email/WhatsApp notification channels.
- Offline upload queue for photos taken without connectivity.
- Admin audit log for deletions, rate limiting, and shareable tracking links.
- Model evaluation harness comparing the VLM against the keyword baseline.
