"""Identity module SQLAlchemy models."""

from __future__ import annotations

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class UserRole(str, enum.Enum):
    LEARNER = "learner"
    PARENT = "parent"
    TEACHER = "teacher"
    SCHOOL_ADMIN = "school_admin"
    CONTENT_EDITOR = "content_editor"
    CONTENT_REVIEWER = "content_reviewer"
    RATER = "rater"
    SUPPORT = "support"
    SUPER_ADMIN = "super_admin"


ADMIN_2FA_REQUIRED_ROLES = {
    UserRole.SUPPORT.value,
    UserRole.SUPER_ADMIN.value,
    UserRole.CONTENT_REVIEWER.value,
}

# Roles that can open the admin panel; their admin requests need the panel password (ADR-004)
ADMIN_PASSWORD_ROLES = {
    UserRole.SUPPORT.value,
    UserRole.SUPER_ADMIN.value,
    UserRole.CONTENT_EDITOR.value,
    UserRole.CONTENT_REVIEWER.value,
}


class User(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "identity_users"

    phone: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    telegram_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True, index=True)
    telegram_username: Mapped[str | None] = mapped_column(String(128), nullable=True)

    full_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    preferred_locale: Mapped[str] = mapped_column(String(16), default="uz", nullable=False)
    target_cefr_level: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    target_exam_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Practice schedule (ADR-005); empty until the learner chooses
    practice_days_per_week: Mapped[int | None] = mapped_column(Integer, nullable=True)
    daily_practice_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    roles: Mapped[list[str]] = mapped_column(JSON, default=lambda: [UserRole.LEARNER.value], nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    bonus_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Admin/Support 2FA enforcement (TZ 9.1)
    two_factor_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    two_factor_secret_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)

    # Admin panel password (ADR-004)
    admin_password_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    admin_password_attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    admin_password_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Parental consent status for minors (<16)
    requires_parental_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    parental_consent_granted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Data residency tag (TZ 9.2)
    data_region: Mapped[str] = mapped_column(String(32), default="uz-tashkent-1", nullable=False)

    sessions: Mapped[list["DeviceSession"]] = relationship(
        "DeviceSession", back_populates="user", cascade="all, delete-orphan"
    )
    parental_consents: Mapped[list["ParentalConsent"]] = relationship(
        "ParentalConsent", back_populates="child_user", cascade="all, delete-orphan"
    )


class DeviceSession(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "identity_device_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    device_name: Mapped[str] = mapped_column(String(255), default="Unknown Device", nullable=False)
    device_fingerprint: Mapped[str | None] = mapped_column(String(128), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(512), nullable=True)

    refresh_token_hash: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    refresh_token_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    two_factor_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    admin_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship("User", back_populates="sessions")


class OTPChallenge(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "identity_otp_challenges"

    phone: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(default=0, nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ParentalConsent(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "identity_parental_consents"
    __table_args__ = (UniqueConstraint("consent_token_hash", name="uq_parental_consent_token"),)

    child_user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    parent_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    parent_full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    consent_token_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)  # pending|granted|revoked
    granted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    child_user: Mapped["User"] = relationship("User", back_populates="parental_consents")


class VoiceSessionToken(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Tracks one-time Voice Gateway session tokens so each JTI can only be redeemed once."""

    __tablename__ = "identity_voice_session_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    jti: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    attempt_id: Mapped[str] = mapped_column(String(64), nullable=False)
    task_id: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class UserConsent(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Records user age confirmation and AI/voice processing consent (P0 compliance)."""

    __tablename__ = "identity_user_consents"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    age_confirmed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    terms_and_ai_consent: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    consent_version: Mapped[str] = mapped_column(String(32), default="v1.0", nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
