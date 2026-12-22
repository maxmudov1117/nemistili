"""Pydantic schemas for Learning Plan module."""

from __future__ import annotations

import uuid
from datetime import date

from pydantic import BaseModel


class SkillStateOut(BaseModel):
    id: uuid.UUID
    skill_key: str
    mastery_score: float
    practice_count: int
    is_weak: bool
    topic_code: str | None = None

    model_config = {"from_attributes": True}


class PlanItemOut(BaseModel):
    id: uuid.UUID
    day_of_week: int
    skill_focus: str
    recommended_module: str
    topic_code: str | None = None
    title_uz: str
    description_uz: str
    estimated_minutes: int
    completed: bool

    model_config = {"from_attributes": True}


class LearningPlanOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    week_start_date: date
    target_cefr: str
    status: str
    items: list[PlanItemOut]

    model_config = {"from_attributes": True}


class SelfProgressOut(BaseModel):
    current_streak_days: int
    longest_streak_days: int
    total_sessions_completed: int
    personal_best_score: float
    delta_vs_previous: float
    comparison_mode: str = "self_only"
    weak_skills: list[SkillStateOut]
