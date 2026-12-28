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

    # OTP authentication. Authority accounts also need this shared code.
    authority_access_code: str = "CIVIC-AUTH"
    # Admin accounts (report moderation/deletion) need this separate code.
    admin_access_code: str = "CIVIC-ADMIN"
    auth_token_ttl_days: int = 30
    auth_secret: str = "civiclens-dev-secret-change-me"
    allow_legacy_login: bool = False

    # OTP delivery. "console" prints the code to the API log and, in
    # development, returns it to the UI so the demo works without an SMS
    # provider. "twilio" and "fast2sms" send real SMS when configured.
    otp_delivery: str = "console"  # console | twilio | fast2sms
    otp_debug_return: bool = True
    otp_ttl_seconds: int = 300
    otp_resend_seconds: int = 30
    otp_max_attempts: int = 5
    otp_max_per_hour: int = 6
    otp_length: int = 6
    otp_country_code: str = "+91"
    twilio_account_sid: str | None = None
    twilio_auth_token: str | None = None
    twilio_from_number: str | None = None
    twilio_messaging_service_sid: str | None = None
    fast2sms_api_key: str | None = None
    fast2sms_sender_id: str | None = None
    fast2sms_route: str = "otp"
    fast2sms_otp_id: str | None = None
    fast2sms_variables_values: str | None = None

    # Optional OpenAI-compatible vision model. Without a key the API falls back
    # to a deterministic keyword classifier so the demo always works offline.
    vlm_api_key: str | None = None
    vlm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    vlm_model: str = "gemini-2.0-flash"
    vlm_timeout_seconds: float = 30.0

    # Reverse geocoding (OpenStreetMap Nominatim). Free, no key. Keep the
    # request rate low and set a descriptive User-Agent per Nominatim policy.
    nominatim_enabled: bool = True
    nominatim_base_url: str = "https://nominatim.openstreetmap.org"
    nominatim_user_agent: str = (
        "CivicLens/0.1 (https://github.com/Dr-Diesel-23/CiVicLenS)"
    )
    nominatim_timeout_seconds: float = 8.0
    nominatim_min_interval_seconds: float = 1.1

    # BBMP ward polygons (GeoJSON, WGS84) used to resolve a pin to its exact
    # ward. Bundled with the app; point it at a newer delimitation to update.
    wards_geojson_path: Path = BASE_DIR / "app" / "data" / "bbmp_wards.geojson"

    # Telegram bot for citizen status alerts. Leave the token empty to disable.
    telegram_bot_token: str | None = None
    telegram_bot_username: str | None = None
    telegram_mode: str = "polling"  # polling | webhook | off
    telegram_webhook_secret: str | None = None
    telegram_poll_timeout_seconds: int = 25

    # Web Push (VAPID). Generate keys with scripts/generate-vapid-keys.py.
    vapid_public_key: str | None = None
    vapid_private_key_b64: str | None = None
    vapid_subject: str = "mailto:civiclens@example.com"

    # Optional X/Twitter posting using OAuth 1.0a user context.
    x_api_key: str | None = None
    x_api_secret: str | None = None
    x_access_token: str | None = None
    x_access_token_secret: str | None = None
    x_api_base_url: str = "https://api.x.com/2"

    # Email dispatch for complaints. Dormant until SMTP credentials are set.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None
    smtp_from_name: str = "CivicLens"

    # Per-department grievance email addresses, keyed by department id.
    # Replace with real addresses to enable email dispatch. These are only
    # used when SMTP is configured above.
    department_grievance_emails: dict[str, str] = {
        "bbmp": "grievance@bbmp.gov.in",
        "bescom": "grievance@bescom.karnataka.gov.in",
        "bwssb": "grievance@bwssb.karnataka.gov.in",
        "btp": "trafficpolice@btp.gov.in",
    }

    # Optional Sentry error monitoring for the API.
    sentry_dsn: str | None = None
    sentry_traces_sample_rate: float = 0.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def vlm_enabled(self) -> bool:
        return bool(self.vlm_api_key)

    @property
    def wards_enabled(self) -> bool:
        return self.wards_geojson_path.is_file()

    @property
    def telegram_enabled(self) -> bool:
        return bool(self.telegram_bot_token and self.telegram_mode != "off")

    @property
    def web_push_enabled(self) -> bool:
        return bool(self.vapid_public_key and self.vapid_private_key_b64)

    @property
    def x_enabled(self) -> bool:
        return bool(
            self.x_api_key
            and self.x_api_secret
            and self.x_access_token
            and self.x_access_token_secret
        )

    @property
    def email_enabled(self) -> bool:
        return bool(
            self.smtp_host
            and self.smtp_username
            and self.smtp_password
            and self.smtp_from
        )

    @property
    def otp_debug_code_enabled(self) -> bool:
        """Return the OTP to the browser only for local console demos."""
        return (
            self.otp_debug_return
            and self.environment != "production"
            and self.otp_delivery == "console"
        )

    @property
    def twilio_enabled(self) -> bool:
        return bool(
            self.otp_delivery == "twilio"
            and self.twilio_account_sid
            and self.twilio_auth_token
            and (self.twilio_from_number or self.twilio_messaging_service_sid)
        )

    @property
    def fast2sms_enabled(self) -> bool:
        return bool(self.otp_delivery == "fast2sms" and self.fast2sms_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
