"""Application settings loaded from environment variables / .env file."""

from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        # Validation errors reach the startup log; never print configured values there.
        hide_input_in_errors=True,
    )

    APP_NAME: str = "Sprachwerk Core API"
    APP_ENV: str = "development"
    APP_URL: str = "http://localhost:3000"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/v1"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://sprachwerk:sprachwerk@localhost:5432/sprachwerk"
    DB_ECHO: bool = False

    # Redis & Celery
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"
    CELERY_TASK_ALWAYS_EAGER: bool = False

    # Security & JWT
    SECRET_KEY: str = ""
    JWT_SECRET_KEY: str = "dev-insecure-secret-change-in-production-min-32-bytes"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    VOICE_TOKEN_EXPIRE_SECONDS: int = 120

    # Auth Providers
    GOOGLE_CLIENT_ID: str = "mock-google-client-id"
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/v1/auth/google/callback"
    TELEGRAM_BOT_TOKEN: str = "mock-telegram-bot-token"
    TELEGRAM_BOT_USERNAME: str = "doychabot"
    TELEGRAM_AUTH_MAX_AGE_SECONDS: int = 86400
    TELEGRAM_INITDATA_MAX_AGE_SECONDS: int = 600
    TELEGRAM_WEBHOOK_SECRET_TOKEN: str = ""
    TELEGRAM_MINIAPP_URL: str = ""
    TELEGRAM_POLLER_ENABLED: bool = True
    ESKIZ_EMAIL: str = ""
    ESKIZ_PASSWORD: str = ""
    OTP_EXPIRE_SECONDS: int = 300
    OTP_MOCK_MODE: bool = False  # True returns the OTP code in the API response (local/test only)

    # Privacy & Compliance (TZ 3.1, 9.1-9.2)
    PARENTAL_CONSENT_AGE_THRESHOLD: int = 16
    AUDIO_RETENTION_DAYS: int = 30
    DATA_RESIDENCY_REGION: str = "uz-tashkent-1"

    # Billing Webhooks & Card-to-Card Manual Payments
    PAYME_SECRET_KEY: str = "payme-dev-secret"
    CLICK_SECRET_KEY: str = "click-dev-secret"
    UZUM_SECRET_KEY: str = "uzum-dev-secret"
    BILLING_GRACE_DAYS: int = 3
    PAYMENT_CARD_NUMBER: str = ""
    PAYMENT_CARD_HOLDER: str = ""

    # Admin & Telegram Bot Admin Controls (loaded strictly from .env, never hardcoded)
    SUPER_ADMIN_EMAILS: str = ""
    ADMIN_TELEGRAM_CHAT_ID: str = ""

    # MinIO / S3 Object Storage
    S3_ENDPOINT_URL: str = "http://minio:9000"
    S3_ACCESS_KEY: str = "minioadmin"
    S3_SECRET_KEY: str = "minioadmin"
    S3_BUCKET_AUDIO: str = "sprachwerk-audio"

    # AI Gateway & Live Gemini
    AI_GATEWAY_URL: str = "http://ai-gateway:8001"
    AI_GATEWAY_API_KEY: str = "dev-ai-gateway-key"
    AI_GATEWAY_TIMEOUT_SECONDS: float = 30.0
    GEMINI_API_KEY: str = ""
    GEMINI_LLM_MODEL: str = "gemini-3.5-flash-lite"
    AI_DAILY_BUDGET_USD: float = 100.0
    DEEPGRAM_API_KEY: str = ""
    AZURE_SPEECH_KEY: str = ""
    AZURE_SPEECH_REGION: str = "germanywestcentral"
    AZURE_TTS_VOICE: str = "de-DE-KatjaNeural"

    # CORS
    CORS_ORIGINS: List[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )

    # Rate Limiting
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 120
    REQUIRE_IDEMPOTENCY_KEY: bool = False

    # Observability (OpenTelemetry)
    OTEL_EXPORTER_OTLP_ENDPOINT: str = ""
    OTEL_SERVICE_NAME: str = "sprachwerk-core-api"

    # Legal disclaimer (TZ 1.4)
    ASSESSMENT_DISCLAIMER_UZ: str = "Taxminiy baho, rasmiy imtihon natijasi emas."
    ASSESSMENT_DISCLAIMER_DE: str = "Unverbindliche Einschätzung, kein offizielles Prüfungsergebnis."

    @model_validator(mode="after")
    def _normalize_secrets(self) -> "Settings":
        default_jwt = "dev-insecure-secret-change-in-production-min-32-bytes"
        if self.SECRET_KEY and self.JWT_SECRET_KEY == default_jwt:
            self.JWT_SECRET_KEY = self.SECRET_KEY
        if self.APP_ENV != "production":
            if not (self.PAYME_SECRET_KEY or "").strip():
                self.PAYME_SECRET_KEY = "payme-dev-secret"
            if not (self.CLICK_SECRET_KEY or "").strip():
                self.CLICK_SECRET_KEY = "click-dev-secret"
            if not (self.UZUM_SECRET_KEY or "").strip():
                self.UZUM_SECRET_KEY = "uzum-dev-secret"
        else:
            self._harden_production()
        return self

    def _harden_production(self) -> None:
        """Refuse to start production with publicly known or missing security settings."""
        for name in ("PAYME_SECRET_KEY", "CLICK_SECRET_KEY", "UZUM_SECRET_KEY"):
            # Blank means "not configured": webhooks for that provider are rejected.
            if getattr(self, name).strip().endswith("-dev-secret"):
                setattr(self, name, "")

        problems: list[str] = []
        if len(self.JWT_SECRET_KEY) < 32 or self.JWT_SECRET_KEY.startswith(("dev-", "change-me")):
            problems.append("JWT_SECRET_KEY (or SECRET_KEY) must be a unique value of at least 32 characters")
        if self.OTP_MOCK_MODE:
            problems.append("OTP_MOCK_MODE must be false")
        if self.TELEGRAM_BOT_TOKEN.strip() in {"", "mock-telegram-bot-token", "your-telegram-bot-token"}:
            problems.append("TELEGRAM_BOT_TOKEN must be set")
        for name in ("S3_ACCESS_KEY", "S3_SECRET_KEY"):
            if getattr(self, name) in {"", "minioadmin"}:
                problems.append(f"{name} must not be the default")
        if problems:
            raise ValueError("Unsafe production configuration: " + "; ".join(problems))

    @property
    def super_admin_email_set(self) -> set[str]:
        return {
            item.strip().lower()
            for item in (self.SUPER_ADMIN_EMAILS or "").split(",")
            if item.strip()
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
