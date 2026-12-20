"""Pydantic schemas for the Exam Profile Engine (Catalog module)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.modules.catalog.models import ContentStatus


class ExamCreate(BaseModel):
    slug: str = Field(..., min_length=2, max_length=64)
    title: str
    format_family: str
    description: str = ""
    disclaimer_uz: str = "Taxminiy baho, rasmiy imtihon natijasi emas."
    disclaimer_de: str = "Unverbindliche Einschätzung, kein offizielles Prüfungsergebnis."


class ExamOut(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    format_family: str
    description: str
    disclaimer_uz: str
    disclaimer_de: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class LevelCreate(BaseModel):
    cefr_code: str = Field(..., pattern=r"^(A1|A2|B1|B2|C1|C2)$")
    title: str
    passing_score_percent: int = 60
    total_duration_minutes: int = 165


class LevelOut(BaseModel):
    id: uuid.UUID
    exam_id: uuid.UUID
    cefr_code: str
    title: str
    passing_score_percent: int
    total_duration_minutes: int

    model_config = {"from_attributes": True}


class ExamProfileVersionCreate(BaseModel):
    version_tag: str = Field(..., min_length=2, max_length=64)
    snapshot_json: dict[str, Any] = Field(default_factory=dict)


class ExamProfileVersionOut(BaseModel):
    id: uuid.UUID
    level_id: uuid.UUID
    version_tag: str
    snapshot_json: dict[str, Any]
    is_current: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ModuleCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    title: str
    duration_minutes: int = 30
    max_score: int = 100
    weight_percent: int = 25
    order_index: int = 0


class ModuleOut(BaseModel):
    id: uuid.UUID
    level_id: uuid.UUID
    code: str
    title: str
    duration_minutes: int
    max_score: int
    weight_percent: int
    order_index: int

    model_config = {"from_attributes": True}


class TaskTypeCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    title: str
    scoring_mode: str = Field(..., pattern=r"^(auto|ai_text|ai_voice|hybrid)$")
    config_schema: dict[str, Any] = Field(default_factory=dict)
    time_limit_seconds: int = 600
    max_points: int = 25
    order_index: int = 0


class TaskTypeOut(BaseModel):
    id: uuid.UUID
    module_id: uuid.UUID
    code: str
    title: str
    scoring_mode: str
    config_schema: dict[str, Any]
    time_limit_seconds: int
    max_points: int
    order_index: int

    model_config = {"from_attributes": True}


class RubricCreate(BaseModel):
    code: str
    title: str
    module_code: str
    cefr_code: str
    criteria_json: list[dict[str, Any]]
    max_score: int = 100
    status: ContentStatus = ContentStatus.PUBLISHED


class RubricVersionOut(BaseModel):
    id: uuid.UUID
    rubric_id: uuid.UUID
    version_number: int
    status: str
    criteria_json: list[dict[str, Any]]
    max_score: int

    model_config = {"from_attributes": True}


class TaskCreate(BaseModel):
    task_type_id: uuid.UUID
    slug: str
    title: str
    is_placement: bool = False
    difficulty_tag: str = "standard"
    skill_tags: list[str] = Field(default_factory=list)
    rubric_version_id: uuid.UUID | None = None
    prompt_json: dict[str, Any]
    answer_key_json: dict[str, Any] = Field(default_factory=dict)
    status: ContentStatus = ContentStatus.DRAFT


class TaskVersionOut(BaseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    rubric_version_id: uuid.UUID | None
    version_number: int
    status: str
    prompt_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class TaskOut(BaseModel):
    id: uuid.UUID
    task_type_id: uuid.UUID
    slug: str
    title: str
    is_placement: bool
    difficulty_tag: str
    skill_tags: list[str]
    latest_version: TaskVersionOut | None = None

    model_config = {"from_attributes": True}


class FullExamProfileOut(BaseModel):
    exam: ExamOut
    level: LevelOut
    profile_version: ExamProfileVersionOut | None
    modules: list[dict[str, Any]]
