"""Analytics Events REST API routes (/v1/analytics)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.analytics_events.schemas import (
    AIRequestLogCreate,
    AIRequestLogOut,
    EventIngestRequest,
    EventOut,
)
from app.modules.analytics_events.service import AnalyticsService
from app.modules.identity.dependencies import AuthContext, get_current_user, require_roles
from app.modules.identity.models import User, UserRole

router = APIRouter(prefix="/analytics", tags=["Analytics & AI Telemetry"])


@router.post("/events", response_model=EventOut, status_code=201)
async def ingest_event(
    body: EventIngestRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = AnalyticsService(db)
    return EventOut.model_validate(await svc.ingest_event(user.id, body))


@router.post("/ai-requests", response_model=AIRequestLogOut, status_code=201)
async def record_ai_request(
    body: AIRequestLogCreate,
    # These rows drive the global AI budget, so learners must not be able to write them.
    auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AnalyticsService(db)
    return AIRequestLogOut.model_validate(await svc.log_ai_request(auth.user.id, body))


@router.get("/ai-requests/summary")
async def get_ai_summary(
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.RATER)),
    db: AsyncSession = Depends(get_db),
):
    svc = AnalyticsService(db)
    return await svc.get_ai_telemetry_summary()
