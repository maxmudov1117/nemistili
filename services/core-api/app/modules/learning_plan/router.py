"""Learning Plan module REST API routes (/v1/learning-plan)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.identity.dependencies import get_current_user
from app.modules.identity.models import User
from app.modules.learning_plan.schemas import LearningPlanOut, PlanItemOut, SelfProgressOut
from app.modules.learning_plan.service import LearningPlanService

router = APIRouter(prefix="/learning-plan", tags=["Learning Plan & Progress"])


@router.get("/weekly", response_model=LearningPlanOut)
async def get_current_weekly_plan(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.get_or_create_current_weekly_plan(user.id, target_cefr=user.target_cefr_level)


@router.post("/weekly", response_model=LearningPlanOut, status_code=201)
async def generate_weekly_plan(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.generate_weekly_plan(user.id, target_cefr=user.target_cefr_level)


class AddPlanItemRequest(BaseModel):
    skill_focus: str = Field(..., min_length=2, max_length=255)
    recommended_module: str = Field(default="sprechen", max_length=32)
    title_uz: str = Field(..., min_length=2, max_length=255)
    description_uz: str = Field(default="", max_length=500)
    estimated_minutes: int = Field(default=20, ge=5, le=120)


@router.post("/items", response_model=PlanItemOut, status_code=201)
async def add_plan_item(
    body: AddPlanItemRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.add_item_to_current_weekly_plan(
        user.id,
        skill_focus=body.skill_focus,
        recommended_module=body.recommended_module,
        title_uz=body.title_uz,
        description_uz=body.description_uz,
        estimated_minutes=body.estimated_minutes,
        target_cefr=user.target_cefr_level,
    )


@router.post("/items/{item_id}/complete", response_model=PlanItemOut)
async def complete_plan_item(
    item_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    item = await svc.mark_plan_item_completed(user.id, item_id)
    return PlanItemOut.model_validate(item)


@router.post("/items/{item_id}/toggle", response_model=PlanItemOut)
async def toggle_plan_item(
    item_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    item = await svc.toggle_plan_item(user.id, item_id)
    return PlanItemOut.model_validate(item)


@router.get("/progress", response_model=SelfProgressOut)
async def get_self_progress(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = LearningPlanService(db)
    return await svc.get_self_progress(user.id)
