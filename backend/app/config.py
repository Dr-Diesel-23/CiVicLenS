from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CivicLens API"
    environment: str = "development"

    database_url: str = (
        "postgresql+psycopg://civiclens@localhost:5433/civiclens"
    )
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    media_dir: Path = BASE_DIR / "media"
    max_upload_bytes: int = 8 * 1024 * 1024

    seed_demo: bool = True
    auto_create_tables: bool = True

    # Demo auth: no SMS/OTP. Authority accounts also need this shared code.
    authority_access_code: str = "CIVIC-AUTH"
    auth_token_ttl_days: int = 30
    auth_secret: str = "civiclens-dev-secret-change-me"

    # Optional OpenAI-compatible vision model. Without a key the API falls back
    # to a deterministic keyword classifier so the demo always works offline.
    vlm_api_key: str | None = None
    vlm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    vlm_model: str = "gemini-2.0-flash"
    vlm_timeout_seconds: float = 30.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def vlm_enabled(self) -> bool:
        return bool(self.vlm_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
