"""Pydantic schemas for Analytics Events module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class EventIngestRequest(BaseModel):
    event_name: str = Field(..., min_length=2, max_length=128)
    module_code: str | None = None
    properties: dict[str, Any] = Field(default_factory=dict)


class EventOut(BaseModel):
    id: uuid.UUID
    pseudonym_id: str
    event_name: str
    module_code: str | None
    properties_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class AIRequestLogCreate(BaseModel):
    trace_id: str
    module_code: str
    model_name: str
    prompt_version: str
    latency_ms: int = Field(..., ge=0)
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    estimated_cost_tiyin: int = Field(default=0, ge=0)
    status: str = Field(default="success", pattern=r"^(success|fallback|error)$")
    confidence: float | None = None


class AIRequestLogOut(BaseModel):
    id: uuid.UUID
    trace_id: str
    pseudonym_id: str
    module_code: str
    model_name: str
    prompt_version: str
    latency_ms: int
    input_tokens: int
    output_tokens: int
    estimated_cost_tiyin: int
    status: str
    confidence: float | None
    created_at: datetime

    model_config = {"from_attributes": True}
