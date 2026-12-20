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
