"""Pydantic schemas for Billing module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.modules.billing.models import SubscriptionStatus


class PlanCreate(BaseModel):
    code: str
    name: str
    tier: str = Field(default="premium", pattern=r"^(freemium|premium|b2b|topup)$")
    price_tiyin: int = Field(..., ge=0)
    currency: str = "UZS"
    billing_period_days: int = 30
    trial_days: int = 7
    features_json: dict[str, Any] = Field(default_factory=dict)


class PlanOut(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    tier: str
    price_tiyin: int
    currency: str
    billing_period_days: int
    trial_days: int
    features_json: dict[str, Any]
    is_active: bool = True

    model_config = {"from_attributes": True}


class PlanUpdate(BaseModel):
    name: str | None = None
    tier: str | None = Field(default=None, pattern=r"^(freemium|premium|b2b|topup)$")
    price_tiyin: int | None = Field(default=None, ge=0)
    billing_period_days: int | None = Field(default=None, ge=0)
    trial_days: int | None = Field(default=None, ge=0)
    features_json: dict[str, Any] | None = None
    is_active: bool | None = None


class CardInfoResponse(BaseModel):
    card_number: str
    card_holder: str
    plans: list[PlanOut]


class ManualReceiptOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    plan_id: uuid.UUID
    amount_tiyin: int
    amount_uzs: int
    card_number_snapshot: str
    receipt_object_key: str
    receipt_content_type: str
    file_sha256: str | None = None
    payment_reference_code: str | None = None
    receipt_url: str | None = None
    status: str
    user_note: str | None = None
    admin_note: str | None = None
    reviewed_by_user_id: uuid.UUID | None = None
    reviewed_at: datetime | None = None
    telegram_message_id: int | None = None
    created_at: datetime
    plan_name: str | None = None
    plan_code: str | None = None
    user_full_name: str | None = None
    user_email: str | None = None


class ReceiptReviewRequest(BaseModel):
    admin_note: str | None = None


class SubscriptionCreateRequest(BaseModel):
    plan_code: str
    provider: str = Field(default="payme", pattern=r"^(payme|click|uzum|card)$")
    promo_code: str | None = None


class SubscriptionTransitionRequest(BaseModel):
    target_status: SubscriptionStatus


class SubscriptionOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    plan_id: uuid.UUID
    status: str
    provider: str
    current_period_start: datetime
    current_period_end: datetime
    grace_until: datetime | None
    canceled_at: datetime | None
    promo_code_applied: str | None

    model_config = {"from_attributes": True}


class WebhookPayload(BaseModel):
    event_id: str = Field(..., min_length=2)
    provider_tx_id: str = Field(..., min_length=2)
    subscription_id: uuid.UUID
    amount_tiyin: int = Field(..., gt=0)
    event_type: str = Field(default="payment_succeeded", pattern=r"^(payment_succeeded|payment_failed|refund)$")


class WebhookResponse(BaseModel):
    provider: str
    event_id: str
    already_processed: bool
    subscription_status: str
    ledger_entry_id: uuid.UUID | None = None


class LedgerEntryOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    subscription_id: uuid.UUID | None
    provider: str
    provider_tx_id: str
    entry_type: str
    amount_tiyin: int
    currency: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PromoCodeCreate(BaseModel):
    code: str = Field(..., min_length=3, max_length=64)
    discount_percent: int = Field(default=0, ge=0, le=100)
    discount_tiyin: int = Field(default=0, ge=0)
    max_redemptions: int = Field(default=100, ge=1)
    expires_at: datetime | None = None


class PromoCodeOut(BaseModel):
    id: uuid.UUID
    code: str
    discount_percent: int
    discount_tiyin: int
    max_redemptions: int
    times_redeemed: int
    is_active: bool

    model_config = {"from_attributes": True}


class LicenseCreateRequest(BaseModel):
    school_id: uuid.UUID
    plan_code: str
    total_seats: int = Field(..., ge=1)
    valid_days: int = Field(default=365, ge=1)


class LicenseSeatAssignRequest(BaseModel):
    user_id: uuid.UUID


class LicenseOut(BaseModel):
    id: uuid.UUID
    school_id: uuid.UUID
    plan_id: uuid.UUID
    total_seats: int
    assigned_user_ids: list[str]
    valid_until: datetime
    status: str

    model_config = {"from_attributes": True}
