"""Learning Plan module REST API routes (/v1/learning-plan)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.identity.dependencies import get_current_user
from app.modules.identity.models import User
from app.modules.learning_plan.schemas import LearningPlanOut, PlanItemOut, SelfProgressOut
from app.modules.learning_plan.service import LearningPlanService

router = APIRouter(prefix="/learning-plan", tags=["Learning Plan & Progress"])


@router.post("/weekly", response_model=LearningPlanOut, status_code=201)
async def generate_weekly_plan(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.generate_weekly_plan(user.id, target_cefr=user.target_cefr_level)


@router.post("/items/{item_id}/complete", response_model=PlanItemOut)
async def complete_plan_item(
    item_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    item = await svc.mark_plan_item_completed(user.id, item_id)
    return PlanItemOut.model_validate(item)


@router.get("/progress", response_model=SelfProgressOut)
async def get_self_progress(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.get_self_progress(user.id)
