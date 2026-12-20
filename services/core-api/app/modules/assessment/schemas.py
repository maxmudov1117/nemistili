"""Pydantic schemas for Assessment module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class AssessmentOut(BaseModel):
    id: uuid.UUID
    attempt_id: uuid.UUID
    user_id: uuid.UUID
    rubric_version_id: uuid.UUID | None
    version_number: int
    supersedes_assessment_id: uuid.UUID | None
    source: str
    model_version: str
    prompt_version: str
    overall_score: float
    max_score: float
    estimated_cefr: str
    confidence: float
    needs_human_review: bool
    criteria_scores_json: dict[str, Any]
    feedback_uz: str
    feedback_de: str
    weak_skills_json: list[str]
    disclaimer_uz: str
    created_at: datetime

    model_config = {"from_attributes": True}


class RescoreRequest(BaseModel):
    reason: str = Field(default="manual_rescore", max_length=255)
    prompt_version: str = "v1.1"


class TeacherOverrideRequest(BaseModel):
    human_score: float = Field(..., ge=0.0, le=100.0)
    estimated_cefr: str = Field(default="B1", pattern=r"^(A1|A2|B1|B2|C1|C2)$")
    criterion_overrides: dict[str, float] = Field(default_factory=dict)
    reviewer_notes: str = Field(default="", max_length=4000)
    calibration_eligible: bool = True


class HumanReviewOut(BaseModel):
    id: uuid.UUID
    assessment_id: uuid.UUID
    reviewer_user_id: uuid.UUID
    resulting_assessment_id: uuid.UUID | None
    ai_score: float
    human_score: float
    score_delta: float
    criterion_overrides_json: dict[str, Any]
    reviewer_notes: str
    calibration_eligible: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TeacherOverrideResponse(BaseModel):
    review: HumanReviewOut
    new_assessment: AssessmentOut
