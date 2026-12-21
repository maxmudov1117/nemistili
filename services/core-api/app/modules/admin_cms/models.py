"""Admin/CMS SQLAlchemy models (PromptRegistry, FeatureFlag, AdminAuditLog)."""

from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class PromptRegistry(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "admin_prompt_registry"
    __table_args__ = (UniqueConstraint("prompt_key", "version_number", name="uq_prompt_key_version"),)

    prompt_key: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    module_code: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)  # draft|review|published|archived
    system_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class FeatureFlag(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "admin_feature_flags"

    key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    rollout_percent: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    description: Mapped[str] = mapped_column(String(512), default="", nullable=False)


class AdminAuditLog(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "admin_audit_logs"

    actor_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(64), nullable=False)
    target_id: Mapped[str] = mapped_column(String(64), nullable=False)
    details_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class B2BDemoLead(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Inbound B2B language center / school demo request."""

    __tablename__ = "admin_b2b_leads"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(64), nullable=False)
    students_band: Mapped[str] = mapped_column(String(64), default="10-50", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="new", nullable=False, index=True)  # new|contacted|closed
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class BroadcastCampaign(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Persisted admin broadcast campaign history."""

    __tablename__ = "admin_broadcast_campaigns"

    actor_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    actor_name: Mapped[str] = mapped_column(String(255), default="Admin", nullable=False)
    channel: Mapped[str] = mapped_column(String(32), default="telegram", nullable=False)  # telegram|email|both
    segment: Mapped[str] = mapped_column(String(64), default="all", nullable=False)
    title: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    link_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    link_text: Mapped[str | None] = mapped_column(String(128), nullable=True)
    targeted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_test: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class WeeklyNewsItem(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Weekly product news items queued for digest emails / Telegram updates."""

    __tablename__ = "admin_weekly_news"

    actor_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    link_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    link_text: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
