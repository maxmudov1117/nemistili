"""Configuration loader for Sprachwerk AI Gateway (loads from .env and environment)."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Literal

from dotenv import dotenv_values
from pydantic import BaseModel, ConfigDict, Field, SecretStr


def _find_env_file() -> Path | None:
    """Locate .env in service root or repository root if present."""
    here = Path(__file__).resolve()
    candidates = [
        here.parent.parent / ".env",
        here.parent.parent.parent.parent / ".env",
    ]
    for path in candidates:
        try:
            if path.is_file():
                return path
        except OSError:
            continue
    return None


def _load_env_mapping() -> dict[str, str]:
    merged: dict[str, str] = {}
    env_path = _find_env_file()
    if env_path is not None:
        try:
            for key, val in dotenv_values(env_path).items():
                if key and val is not None:
                    merged[key.upper()] = val
        except OSError:
            pass
    for key, val in os.environ.items():
        merged[key.upper()] = val
    return merged


class Settings(BaseModel):
    """Runtime configuration loaded from .env and environment variables."""

    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    # Provider routing
    ai_primary_provider: Literal["gemini", "mock"] = Field(
        default="gemini",
        alias="AI_PRIMARY_PROVIDER",
    )
    ai_fallback_provider: Literal["gemini", "mock"] = Field(
        default="mock",
        alias="AI_FALLBACK_PROVIDER",
    )
    stt_provider: Literal["mock", "gemini"] = Field(
        default="mock",
        alias="STT_PROVIDER",
    )
    tts_provider: Literal["mock"] = Field(
        default="mock",
        alias="TTS_PROVIDER",
    )
    pronunciation_provider: Literal["mock", "azure"] = Field(
        default="mock",
        alias="PRONUNCIATION_PROVIDER",
    )

    # Gemini credentials & model routing
    gemini_api_key: SecretStr = Field(
        default=SecretStr(""),
        alias="GEMINI_API_KEY",
    )
    gemini_base_url: str = Field(
        default="https://generativelanguage.googleapis.com/v1beta",
        alias="GEMINI_BASE_URL",
    )
    gemini_llm_model: str = Field(
        default="gemini-2.0-flash",
        alias="GEMINI_LLM_MODEL",
    )
    gemini_assessment_model: str = Field(
        default="gemini-2.0-flash",
        alias="GEMINI_ASSESSMENT_MODEL",
    )
    gemini_audio_model: str = Field(
        default="gemini-2.0-flash",
        alias="GEMINI_AUDIO_MODEL",
    )

    # Per-session cost & usage guardrails (TZ 4.6)
    ai_session_budget_usd: float = Field(
        default=0.50,
        gt=0.0,
        alias="AI_SESSION_BUDGET_USD",
    )
    ai_session_soft_cap_ratio: float = Field(
        default=0.85,
        gt=0.0,
        le=1.0,
        alias="AI_SESSION_SOFT_CAP_RATIO",
    )
    ai_session_max_tokens: int = Field(
        default=64_000,
        gt=0,
        alias="AI_SESSION_MAX_TOKENS",
    )
    ai_session_max_audio_seconds: float = Field(
        default=900.0,
        gt=0.0,
        alias="AI_SESSION_MAX_AUDIO_SECONDS",
    )

    # Reliability controls (TZ 4.1)
    ai_timeout_seconds: float = Field(
        default=30.0,
        gt=0.0,
        alias="AI_TIMEOUT_SECONDS",
    )
    ai_max_retries: int = Field(
        default=2,
        ge=0,
        alias="AI_MAX_RETRIES",
    )
    ai_retry_base_delay_sec: float = Field(
        default=0.2,
        ge=0.0,
        alias="AI_RETRY_BASE_DELAY_SEC",
    )
    circuit_breaker_failure_threshold: int = Field(
        default=3,
        ge=1,
        alias="CIRCUIT_BREAKER_FAILURE_THRESHOLD",
    )
    circuit_breaker_recovery_seconds: float = Field(
        default=30.0,
        gt=0.0,
        alias="CIRCUIT_BREAKER_RECOVERY_SECONDS",
    )

    # Privacy & compliance (TZ 9.2)
    zero_data_retention: bool = Field(
        default=True,
        alias="ZERO_DATA_RETENTION",
    )


def get_settings(**overrides: Any) -> Settings:
    """Instantiate Settings from .env + os.environ with optional explicit overrides."""
    data: dict[str, Any] = _load_env_mapping()
    for key, val in overrides.items():
        data[key.upper()] = val
    return Settings.model_validate(data)
