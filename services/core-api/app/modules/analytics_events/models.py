"""Analytics Events SQLAlchemy models (pseudonymized AnalyticsEvent + AIRequestLog)."""

from __future__ import annotations

import uuid

from sqlalchemy import Float, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class AnalyticsEvent(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Pseudonymized product analytics event (stores hashed user_id, never raw PII)."""

    __tablename__ = "analytics_events"

    pseudonym_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    event_name: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    module_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    properties_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class AIRequestLog(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Operational telemetry for AI Gateway requests (latency, tokens, cost in tiyin, fallback rate)."""

    __tablename__ = "analytics_ai_request_logs"

    trace_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    pseudonym_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    module_code: Mapped[str] = mapped_column(String(32), nullable=False)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(32), nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    estimated_cost_tiyin: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="success", nullable=False)  # success|fallback|error
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
