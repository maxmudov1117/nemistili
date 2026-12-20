"""Pydantic schemas for Notifications module."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class SendNotificationRequest(BaseModel):
    user_id: uuid.UUID
    channel: str = Field(..., pattern=r"^(telegram|sms|email)$")
    recipient: str = Field(..., min_length=3, max_length=255)
    template_key: str = Field(default="study_reminder", max_length=64)
    message: str = Field(..., min_length=2, max_length=2000)


class NotificationOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    channel: str
    recipient_masked: str
    template_key: str
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}
