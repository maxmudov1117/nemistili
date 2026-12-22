"""Analytics Events service interface (pseudonymized ingestion & AI telemetry)."""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.logging import mask_pii_dict
from app.modules.analytics_events.models import AIRequestLog, AnalyticsEvent
from app.modules.analytics_events.schemas import AIRequestLogCreate, EventIngestRequest


def pseudonymize_user_id(user_id: uuid.UUID) -> str:
    salt = get_settings().JWT_SECRET_KEY
    return hashlib.sha256(f"{salt}:{user_id}".encode("utf-8")).hexdigest()[:32]


class AnalyticsService:
    """Declared internal service interface for the `analytics_events` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def ingest_event(self, user_id: uuid.UUID, data: EventIngestRequest) -> AnalyticsEvent:
        evt = AnalyticsEvent(
            pseudonym_id=pseudonymize_user_id(user_id),
            event_name=data.event_name,
            module_code=data.module_code,
            properties_json=mask_pii_dict(data.properties),
        )
        self.db.add(evt)
        await self.db.flush()
        return evt

    async def log_ai_request(self, user_id: uuid.UUID, data: AIRequestLogCreate) -> AIRequestLog:
        log = AIRequestLog(
            trace_id=data.trace_id,
            pseudonym_id=pseudonymize_user_id(user_id),
            module_code=data.module_code,
            model_name=data.model_name,
            prompt_version=data.prompt_version,
            latency_ms=data.latency_ms,
            input_tokens=data.input_tokens,
            output_tokens=data.output_tokens,
            estimated_cost_tiyin=data.estimated_cost_tiyin,
            status=data.status,
            confidence=data.confidence,
        )
        self.db.add(log)
        await self.db.flush()
        return log

    async def get_ai_telemetry_summary(self) -> dict[str, Any]:
        total = (await self.db.execute(select(func.count(AIRequestLog.id)))).scalar_one()
        avg_latency = (await self.db.execute(select(func.avg(AIRequestLog.latency_ms)))).scalar_one()
        total_cost = (await self.db.execute(select(func.sum(AIRequestLog.estimated_cost_tiyin)))).scalar_one()
        fallback_count = (
            await self.db.execute(
                select(func.count(AIRequestLog.id)).where(AIRequestLog.status == "fallback")
            )
        ).scalar_one()
        return {
            "total_ai_requests": total,
            "avg_latency_ms": round(float(avg_latency or 0.0), 2),
            "total_cost_tiyin": int(total_cost or 0),
            "fallback_rate": round((fallback_count / total), 4) if total > 0 else 0.0,
        }

    async def get_today_ai_usage(self) -> dict[str, Any]:
        today_start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
        stmt = select(
            func.count(AIRequestLog.id),
            func.coalesce(func.sum(AIRequestLog.input_tokens + AIRequestLog.output_tokens), 0),
            func.coalesce(func.sum(AIRequestLog.estimated_cost_tiyin), 0),
        ).where(AIRequestLog.created_at >= today_start)
        row = (await self.db.execute(stmt)).one()
        requests_today = int(row[0] or 0)
        tokens_today = int(row[1] or 0)
        cost_tiyin_today = int(row[2] or 0)
        # 1 USD ~= 12,800 UZS = 1,280,000 tiyin
        cost_usd_today = round(cost_tiyin_today / 1_280_000.0, 6)
        return {
            "ai_requests_today": requests_today,
            "ai_tokens_today": tokens_today,
            "ai_cost_today_tiyin": cost_tiyin_today,
            "ai_cost_today_usd": cost_usd_today,
        }

    async def count_user_ai_requests(self, user_id: uuid.UUID, *, module_code: str, since: datetime) -> int:
        stmt = select(func.count(AIRequestLog.id)).where(
            AIRequestLog.pseudonym_id == pseudonymize_user_id(user_id),
            AIRequestLog.module_code == module_code,
            AIRequestLog.status == "success",
            AIRequestLog.created_at >= since,
        )
        return int((await self.db.execute(stmt)).scalar_one() or 0)

    async def get_user_today_ai_requests(self, user_id: uuid.UUID) -> int:
        today_start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
        pseudo = pseudonymize_user_id(user_id)
        stmt = select(func.count(AIRequestLog.id)).where(
            AIRequestLog.pseudonym_id == pseudo,
            AIRequestLog.created_at >= today_start,
            # Dictation is an input method, not an exercise; it counts only toward cost.
            AIRequestLog.module_code != "stt",
        )
        return int((await self.db.execute(stmt)).scalar_one() or 0)
