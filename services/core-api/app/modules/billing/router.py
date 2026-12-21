"""Billing module REST API routes (/v1/billing)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Header, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.modules.billing.schemas import (
    CardInfoResponse,
    LedgerEntryOut,
    LicenseCreateRequest,
    LicenseOut,
    LicenseSeatAssignRequest,
    ManualReceiptOut,
    PlanCreate,
    PlanOut,
    PromoCodeCreate,
    PromoCodeOut,
    SubscriptionCreateRequest,
    SubscriptionOut,
    SubscriptionTransitionRequest,
    WebhookPayload,
    WebhookResponse,
)
from app.modules.billing.quota import get_user_quota_summary
from app.modules.billing.service import BillingService
from app.modules.identity.dependencies import AuthContext, get_current_user, require_roles
from app.modules.identity.models import User, UserRole

router = APIRouter(prefix="/billing", tags=["Billing & Subscriptions"])


@router.get("/quota")
async def get_my_quota(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_user_quota_summary(db, user)


@router.get("/card-info", response_model=CardInfoResponse)
async def get_card_info(db: AsyncSession = Depends(get_db)):
    settings = get_settings()
    svc = BillingService(db)
    plans = [PlanOut.model_validate(p) for p in await svc.list_plans()]
    return CardInfoResponse(
        card_number=settings.PAYMENT_CARD_NUMBER,
        card_holder=settings.PAYMENT_CARD_HOLDER,
        plans=plans,
    )


@router.post("/receipts", response_model=ManualReceiptOut, status_code=201)
async def submit_manual_receipt(
    plan_id: uuid.UUID = Form(...),
    file: UploadFile = File(...),
    note: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    file_bytes = await file.read()
    svc = BillingService(db)
    return await svc.create_manual_receipt(
        user_id=user.id,
        plan_id=plan_id,
        filename=file.filename or "receipt.jpg",
        content_type=file.content_type or "application/octet-stream",
        file_bytes=file_bytes,
        user_note=note,
    )


@router.get("/receipts/my", response_model=list[ManualReceiptOut])
async def list_my_receipts(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return await svc.list_user_receipts(user.id)


@router.get("/plans", response_model=list[PlanOut])
async def list_plans(db: AsyncSession = Depends(get_db)):
    svc = BillingService(db)
    return [PlanOut.model_validate(p) for p in await svc.list_plans()]


@router.post("/plans", response_model=PlanOut, status_code=201)
async def create_plan(
    body: PlanCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return PlanOut.model_validate(await svc.create_plan(body))


@router.post("/promo-codes", response_model=PromoCodeOut, status_code=201)
async def create_promo_code(
    body: PromoCodeCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return PromoCodeOut.model_validate(await svc.create_promo_code(body))


@router.post("/subscriptions", response_model=SubscriptionOut, status_code=201)
async def create_subscription(
    body: SubscriptionCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    sub = await svc.create_subscription(
        user_id=user.id,
        plan_code=body.plan_code,
        provider=body.provider,
        promo_code=body.promo_code,
    )
    return SubscriptionOut.model_validate(sub)


@router.get("/subscriptions", response_model=list[SubscriptionOut])
async def list_my_subscriptions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return [SubscriptionOut.model_validate(s) for s in await svc.list_user_subscriptions(user.id)]


@router.post("/subscriptions/{subscription_id}/transition", response_model=SubscriptionOut)
async def transition_subscription(
    subscription_id: uuid.UUID,
    body: SubscriptionTransitionRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    sub = await svc.transition_subscription(subscription_id, body.target_status)
    return SubscriptionOut.model_validate(sub)


@router.post("/webhooks/{provider}", response_model=WebhookResponse)
async def handle_payment_webhook(
    provider: str,
    body: WebhookPayload,
    request: Request,
    x_webhook_signature: str | None = Header(default=None, alias="X-Webhook-Signature"),
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    svc = BillingService(db)
    return await svc.process_payment_webhook(
        provider_name=provider,
        raw_body=raw_body,
        signature=x_webhook_signature,
        payload=body,
    )


@router.get("/ledger", response_model=list[LedgerEntryOut])
async def list_my_ledger(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return [LedgerEntryOut.model_validate(e) for e in await svc.list_ledger_entries(user.id)]


@router.post("/licenses", response_model=LicenseOut, status_code=201)
async def create_b2b_license(
    body: LicenseCreateRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SCHOOL_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return LicenseOut.model_validate(await svc.create_b2b_license(body))


@router.post("/licenses/{license_id}/assign", response_model=LicenseOut)
async def assign_b2b_seat(
    license_id: uuid.UUID,
    body: LicenseSeatAssignRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.SCHOOL_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = BillingService(db)
    return LicenseOut.model_validate(await svc.assign_license_seat(license_id, body.user_id))
