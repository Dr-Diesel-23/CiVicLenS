# Database

PostgreSQL 16 schema, migrations, and local data for CivicLens.

```
database/
├── alembic.ini          Alembic config (script_location = %(here)s/alembic)
├── alembic/
│   ├── env.py           Loads backend/app models and DATABASE_URL
│   ├── script.py.mako   Migration template
│   └── versions/        Revision history
└── .pgdata/             Local Postgres cluster (git-ignored)
```

The SQLAlchemy models themselves live in `backend/app/models.py`; Alembic reads them
through `backend/app/database.py` and `backend/app/config.py`.

## Run migrations

From the repository root:

```powershell
cd backend
.venv\Scripts\python.exe -m alembic -c ..\database\alembic.ini upgrade head
.venv\Scripts\python.exe -m alembic -c ..\database\alembic.ini current
```

Create a new revision after editing models:

```powershell
cd backend
.venv\Scripts\python.exe -m alembic -c ..\database\alembic.ini revision --autogenerate -m "describe change"
```

## Local cluster

`scripts/run-local-postgres.ps1` starts the cluster in `database/.pgdata` on port 5433
(user/db `civiclens`). Docker Compose uses the `postgis/postgis:16-3.4` image on port
5432 instead.

`DATABASE_URL` is read from `backend/.env`.
