"""Notifications SQLAlchemy models."""

from __future__ import annotations

import uuid

from sqlalchemy import JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class NotificationLog(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "notifications_logs"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(32), nullable=False)  # telegram|sms|email
    recipient_masked: Mapped[str] = mapped_column(String(128), nullable=False)
    template_key: Mapped[str] = mapped_column(String(64), nullable=False)
    message_preview: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="sent", nullable=False)  # sent|failed|queued
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
