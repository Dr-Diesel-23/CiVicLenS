FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Build context is the repository root so the image can include both the
# backend application and the database migrations.
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY backend ./backend
COPY database ./database

RUN mkdir -p /app/backend/media

WORKDIR /app/backend
EXPOSE 8000

CMD ["sh", "-c", "alembic -c ../database/alembic.ini upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
