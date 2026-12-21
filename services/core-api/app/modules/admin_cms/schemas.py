"""Pydantic schemas for Admin/CMS module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.modules.catalog.models import ContentStatus


class ContentTransitionRequest(BaseModel):
    status: ContentStatus


class PromptCreateRequest(BaseModel):
    prompt_key: str = Field(..., min_length=2, max_length=128)
    module_code: str = Field(..., min_length=2, max_length=32)
    system_prompt: str = Field(..., min_length=10)
    status: ContentStatus = ContentStatus.DRAFT
    metadata_json: dict[str, Any] = Field(default_factory=dict)


class PromptOut(BaseModel):
    id: uuid.UUID
    prompt_key: str
    version_number: int
    module_code: str
    status: str
    system_prompt: str
    metadata_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class FeatureFlagUpsertRequest(BaseModel):
    key: str = Field(..., min_length=2, max_length=128)
    enabled: bool = False
    rollout_percent: int = Field(default=100, ge=0, le=100)
    description: str = ""


class FeatureFlagOut(BaseModel):
    id: uuid.UUID
    key: str
    enabled: bool
    rollout_percent: int
    description: str

    model_config = {"from_attributes": True}


class AuditLogOut(BaseModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID
    action: str
    target_type: str
    target_id: str
    details_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class B2BLeadCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    organization: str = Field(..., min_length=2, max_length=255)
    phone: str = Field(..., min_length=7, max_length=64)
    students_band: str = Field(default="10-50", max_length=64)
    notes: str | None = None


class B2BLeadUpdateRequest(BaseModel):
    status: str | None = Field(default=None, pattern=r"^(new|contacted|closed)$")
    notes: str | None = None


class B2BLeadOut(BaseModel):
    id: uuid.UUID
    name: str
    organization: str
    phone: str
    students_band: str
    status: str
    notes: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminUserPlanUpdateRequest(BaseModel):
    plan_id: uuid.UUID | None = None
    duration_days: int | None = Field(default=None, ge=1, le=730)


class AdminSelfUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=32)


class AdminUserCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=255)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=32)
    role: str = Field(default="learner", pattern=r"^(learner|teacher|support|content_editor|super_admin)$")
    target_cefr_level: str = Field(default="B1", pattern=r"^(A1|A2|B1|B2|C1)$")
    is_internal: bool = False


class AdminUserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=32)
    roles: list[str] | None = None
    is_active: bool | None = None
    is_internal: bool | None = None
    target_cefr_level: str | None = Field(default=None, pattern=r"^(A1|A2|B1|B2|C1)$")


class AdminUserBonusRequest(BaseModel):
    mode: str = Field(default="add", pattern=r"^(add|subtract)$")
    minutes: int = Field(..., ge=1, le=10000)
    amount_uzs: int | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=255)


class AdminToggleBlockRequest(BaseModel):
    is_active: bool


class AdminTestCreateRequest(BaseModel):
    module_code: str = Field(..., pattern=r"^(lesen|hoeren|schreiben|sprechen|sprachbausteine)$")
    cefr_code: str = Field(default="B1", pattern=r"^(A1|A2|B1|B2|C1)$")
    title: str = Field(..., min_length=2, max_length=255)
    slug: str | None = None
    exam_slug: str | None = None
    prompt_json: dict[str, Any] = Field(default_factory=dict)
    answer_key_json: dict[str, Any] | None = None
    skill_tags: list[str] = Field(default_factory=list)
    difficulty_tag: str = "standard"
    is_placement: bool = False
    status: ContentStatus = ContentStatus.PUBLISHED


class AdminTestUpdateRequest(BaseModel):
    title: str | None = None
    prompt_json: dict[str, Any] | None = None
    answer_key_json: dict[str, Any] | None = None
    skill_tags: list[str] | None = None
    difficulty_tag: str | None = None
    is_placement: bool | None = None
    status: ContentStatus | None = None


class BroadcastRequest(BaseModel):
    segment: str = Field(
        default="all",
        pattern=r"^(all|b1|b2|B1|B2|free|premium|inactive|has_email|has_telegram)$",
    )
    message: str = Field(..., min_length=2, max_length=4000)
    channel: str = Field(default="telegram", pattern=r"^(telegram|email|both)$")
    title: str = Field(default="", max_length=255)
    link_url: str | None = Field(default=None, max_length=512)
    link_text: str | None = Field(default=None, max_length=128)
    test_only: bool = False


class BroadcastResponse(BaseModel):
    segment: str
    targeted: int
    sent: int
    failed: int
    channel: str = "telegram"
    campaign_id: str | None = None


class BroadcastCampaignOut(BaseModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID
    actor_name: str
    channel: str
    segment: str
    title: str
    message: str
    link_url: str | None = None
    link_text: str | None = None
    targeted: int
    sent: int
    failed: int
    is_test: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class WeeklyNewsCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    summary: str = Field(..., min_length=4, max_length=2000)
    link_url: str | None = Field(default=None, max_length=512)
    link_text: str | None = Field(default=None, max_length=128)


class WeeklyNewsOut(BaseModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID
    title: str
    summary: str
    link_url: str | None = None
    link_text: str | None = None
    is_published: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AIControlsOut(BaseModel):
    daily_budget_usd: float
    free_tier_kill_switch: bool
    free_daily_limit: int


class AIControlsUpdateRequest(BaseModel):
    daily_budget_usd: float | None = Field(default=None, ge=0.0)
    free_tier_kill_switch: bool | None = None
    free_daily_limit: int | None = Field(default=None, ge=0)


class TelegramAdminInviteResponse(BaseModel):
    invite_token: str
    expires_in: int
    command: str
