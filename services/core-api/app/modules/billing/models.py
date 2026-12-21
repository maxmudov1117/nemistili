"""Billing SQLAlchemy models (monetary values strictly in integer tiyin; LedgerEntry is immutable)."""

from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    event,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class SubscriptionStatus(str, enum.Enum):
    TRIAL = "trial"
    ACTIVE = "active"
    GRACE = "grace"
    PAST_DUE = "past_due"
    EXPIRED = "expired"
    CANCELED = "canceled"


SUBSCRIPTION_TRANSITIONS: dict[str, set[str]] = {
    SubscriptionStatus.TRIAL.value: {
        SubscriptionStatus.ACTIVE.value,
        SubscriptionStatus.GRACE.value,
        SubscriptionStatus.EXPIRED.value,
        SubscriptionStatus.CANCELED.value,
    },
    SubscriptionStatus.ACTIVE.value: {
        SubscriptionStatus.GRACE.value,
        SubscriptionStatus.EXPIRED.value,
        SubscriptionStatus.CANCELED.value,
    },
    SubscriptionStatus.GRACE.value: {
        SubscriptionStatus.ACTIVE.value,
        SubscriptionStatus.PAST_DUE.value,
        SubscriptionStatus.EXPIRED.value,
        SubscriptionStatus.CANCELED.value,
    },
    SubscriptionStatus.PAST_DUE.value: {
        SubscriptionStatus.ACTIVE.value,
        SubscriptionStatus.CANCELED.value,
    },
    SubscriptionStatus.EXPIRED.value: {
        SubscriptionStatus.ACTIVE.value,  # renewal / re-subscription
    },
    SubscriptionStatus.CANCELED.value: {
        SubscriptionStatus.ACTIVE.value,  # re-subscription
    },
}


class Plan(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "billing_plans"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    tier: Mapped[str] = mapped_column(String(32), default="freemium", nullable=False)  # freemium|premium|b2b
    price_tiyin: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="UZS", nullable=False)
    billing_period_days: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    trial_days: Mapped[int] = mapped_column(Integer, default=7, nullable=False)
    features_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Subscription(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "billing_subscriptions"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    plan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("billing_plans.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default=SubscriptionStatus.TRIAL.value, nullable=False)
    provider: Mapped[str] = mapped_column(String(32), default="payme", nullable=False)  # payme|click|uzum|card
    current_period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    current_period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    grace_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    canceled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    promo_code_applied: Mapped[str | None] = mapped_column(String(64), nullable=True)


class LedgerEntry(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Append-only, immutable financial ledger (amounts in integer tiyin)."""

    __tablename__ = "billing_ledger_entries"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True, index=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_tx_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False)  # charge|refund|discount|b2b_invoice
    amount_tiyin: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="UZS", nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


@event.listens_for(LedgerEntry, "before_update")
def _prevent_ledger_update(mapper, connection, target):
    raise ValueError("LedgerEntry records are immutable and cannot be updated.")


@event.listens_for(LedgerEntry, "before_delete")
def _prevent_ledger_delete(mapper, connection, target):
    raise ValueError("LedgerEntry records are immutable and cannot be deleted.")


class PaymentWebhookEvent(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Idempotency ledger for incoming Payme / Click / Uzum / Card webhooks."""

    __tablename__ = "billing_webhook_events"
    __table_args__ = (UniqueConstraint("provider", "provider_event_id", name="uq_provider_event_id"),)

    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_event_id: Mapped[str] = mapped_column(String(128), nullable=False)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    processed_status: Mapped[str] = mapped_column(String(32), default="processed", nullable=False)


class PromoCode(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "billing_promo_codes"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    discount_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    discount_tiyin: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    max_redemptions: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    times_redeemed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class License(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Seat-based B2B school/center license."""

    __tablename__ = "billing_b2b_licenses"

    school_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    plan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("billing_plans.id", ondelete="RESTRICT"), nullable=False
    )
    total_seats: Mapped[int] = mapped_column(Integer, nullable=False)
    assigned_user_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)


class ManualPaymentReceipt(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Card-to-card manual payment receipt submitted by a learner for admin approval."""

    __tablename__ = "billing_manual_receipts"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    plan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("billing_plans.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    amount_tiyin: Mapped[int] = mapped_column(BigInteger, nullable=False)
    card_number_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)
    receipt_object_key: Mapped[str] = mapped_column(String(512), nullable=False)
    receipt_content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_sha256: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True, index=True)
    payment_reference_code: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False, index=True)
    user_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    admin_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    telegram_message_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
