from __future__ import annotations

import pytest

from app.config import Settings
from app.telemetry import metrics


@pytest.fixture(autouse=True)
def reset_metrics() -> None:
    metrics.reset()


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        redis_url="memory://",
        core_api_url="",
        voice_max_concurrent_sessions=300,
        voice_resume_window_seconds=30,
        voice_turn_latency_slo_ms=2500,
        ai_primary_provider="mock",
        ai_fallback_provider="mock",
        gemini_api_key="",
        secret_key="test-secret-key",
    )
