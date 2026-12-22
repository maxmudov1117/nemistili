from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_SERVICE_ROOT = Path(__file__).resolve().parent.parent
_WORKSPACE_ROOT = _SERVICE_ROOT.parent.parent


class Settings(BaseSettings):
    """Runtime configuration for the stateless Voice Gateway."""

    model_config = SettingsConfigDict(
        env_file=(
            str(_WORKSPACE_ROOT / ".env"),
            str(_SERVICE_ROOT / ".env"),
        ),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        populate_by_name=True,
        hide_input_in_errors=True,
    )

    service_name: str = Field(default="voice-gateway")
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices("app_env", "environment"),
    )
    log_level: str = Field(default="INFO")

    # Concurrency, resume window, and latency SLO
    voice_max_concurrent_sessions: int = Field(default=300, ge=1, le=5000)
    voice_resume_window_seconds: int = Field(default=30, ge=5, le=300)
    voice_turn_latency_slo_ms: int = Field(default=2500, ge=500, le=10000)
    voice_avg_session_duration_seconds: int = Field(default=360, ge=60)

    # Latency stage budgets (ms)
    stt_target_ms: int = Field(default=400)
    llm_ttft_target_ms: int = Field(default=500)
    tts_first_chunk_target_ms: int = Field(default=300)

    # Barge-in & VAD tuning
    barge_in_min_speech_ms: int = Field(default=450)
    barge_in_cooldown_ms: int = Field(default=1200)
    vad_silence_endpoint_ms: int = Field(default=650)

    # External dependencies
    redis_url: str = Field(default="redis://localhost:6379/0")
    core_api_url: str = Field(default="http://localhost:8000")
    s3_bucket: str = Field(default="sprachwerk-voice-sessions")
    s3_endpoint_url: str = Field(default="")

    # AI providers
    gemini_api_key: str = Field(default="")
    gemini_llm_model: str = Field(
        default="gemini-3.5-flash-lite",
        validation_alias=AliasChoices("gemini_llm_model", "gemini_model"),
    )
    ai_primary_provider: str = Field(default="gemini")
    ai_fallback_provider: str = Field(default="mock")
    deepgram_api_key: str = Field(default="")
    azure_speech_key: str = Field(default="")
    azure_speech_region: str = Field(default="germanywestcentral")
    azure_tts_voice: str = Field(default="de-DE-KatjaNeural")
    provider_timeout_seconds: float = Field(default=8.0, ge=1.0, le=30.0)

    # Observability (OpenTelemetry)
    otel_exporter_otlp_endpoint: str = Field(default="")
    otel_service_name: str = Field(default="sprachwerk-voice-gateway")

    # Security
    secret_key: str = Field(default="dev-secret-change-in-production")
    require_signed_session_token: bool = Field(default=False)

    @model_validator(mode="after")
    def _harden_production(self) -> "Settings":
        """In production, never accept unsigned tokens or a publicly known signing secret."""
        if self.environment.strip().lower() == "production":
            if len(self.secret_key) < 32 or self.secret_key.startswith(("dev-", "change-me")):
                raise ValueError("SECRET_KEY must be a unique value of at least 32 characters in production.")
            self.require_signed_session_token = True
        return self

    @property
    def gemini_model(self) -> str:
        """Backward-compatible alias for gemini_llm_model."""
        return self.gemini_llm_model


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
