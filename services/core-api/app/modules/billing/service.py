"""Billing module service interface."""

from __future__ import annotations

import hashlib
import json
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.core.logging import get_logger
from app.core.storage import StorageService
from app.modules.billing.models import (
    SUBSCRIPTION_TRANSITIONS,
    LedgerEntry,
    License,
    ManualPaymentReceipt,
    PaymentWebhookEvent,
    Plan,
    PromoCode,
    Subscription,
    SubscriptionStatus,
)
from app.modules.billing.providers import get_payment_provider
from app.modules.billing.schemas import (
    LicenseCreateRequest,
    ManualReceiptOut,
    PlanCreate,
    PlanUpdate,
    PromoCodeCreate,
    WebhookPayload,
    WebhookResponse,
)

def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _is_subscription_expired(sub: Subscription, now: datetime) -> bool:
    period_end = _as_utc(sub.current_period_end)
    grace_until = _as_utc(sub.grace_until)
    if period_end is None:
        return False
    effective_end = max(period_end, grace_until) if grace_until is not None else period_end
    now_utc = _as_utc(now) or now
    return effective_end < now_utc


logger = get_logger("sprachwerk.billing.service")


def _has_real_bot_token(token: str) -> bool:
    clean = (token or "").strip()
    return bool(clean) and not clean.startswith("mock-") and clean != "your-telegram-bot-token"


async def send_telegram_text(chat_id: str, text: str) -> int | None:
    """Send a Telegram text message if a real bot token and chat_id are configured."""
    settings = get_settings()
    token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    if not chat_id or not _has_real_bot_token(token):
        return None
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": text},
            )
            if resp.status_code == 200:
                payload = resp.json()
                return (payload.get("result") or {}).get("message_id")
    except Exception as exc:
        logger.warning("Telegram sendMessage failed", extra={"error": str(exc)})
    return None


async def send_receipt_to_admin_telegram(
    *,
    chat_id: str,
    caption: str,
    file_bytes: bytes,
    filename: str,
    content_type: str,
    receipt_id: uuid.UUID,
) -> int | None:
    """Send a manual payment receipt photo/document with inline approve/reject buttons to Admin Telegram."""
    settings = get_settings()
    token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    if not chat_id or not _has_real_bot_token(token):
        return None

    is_image = (content_type or "").lower().startswith("image/")
    method = "sendPhoto" if is_image else "sendDocument"
    file_field = "photo" if is_image else "document"
    reply_markup = json.dumps(
        {
            "inline_keyboard": [
                [
                    {"text": "✅ Tasdiqlash", "callback_data": f"approve_rcpt:{receipt_id}"},
                    {"text": "❌ Rad etish", "callback_data": f"reject_rcpt:{receipt_id}"},
                ]
            ]
        }
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"https://api.telegram.org/bot{token}/{method}",
                data={
                    "chat_id": chat_id,
                    "caption": caption,
                    "reply_markup": reply_markup,
                },
                files={file_field: (filename, file_bytes, content_type)},
            )
            if resp.status_code == 200:
                payload = resp.json()
                return (payload.get("result") or {}).get("message_id")
            logger.warning(
                "Telegram receipt notification returned non-200",
                extra={"status_code": resp.status_code, "body": resp.text[:200]},
            )
    except Exception as exc:
        logger.warning("Telegram receipt notification failed", extra={"error": str(exc)})
    return None


class BillingService:
    """Declared internal service interface for the `billing` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    # ── Plans & Promo Codes ──────────────────────────────────────────────

    async def create_plan(self, data: PlanCreate) -> Plan:
        plan = Plan(**data.model_dump())
        self.db.add(plan)
        await self.db.flush()
        return plan

    async def list_plans(self) -> list[Plan]:
        stmt = select(Plan).where(Plan.is_active.is_(True), Plan.deleted_at.is_(None)).order_by(Plan.price_tiyin.asc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def list_all_plans(self) -> list[Plan]:
        stmt = select(Plan).where(Plan.deleted_at.is_(None)).order_by(Plan.price_tiyin.asc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_plan_by_id(self, plan_id: uuid.UUID) -> Plan:
        stmt = select(Plan).where(Plan.id == plan_id, Plan.deleted_at.is_(None))
        plan = (await self.db.execute(stmt)).scalar_one_or_none()
        if not plan:
            raise AppError(code="PLAN_NOT_FOUND", message=f"Plan '{plan_id}' not found.", status_code=404)
        return plan

    async def update_plan(self, plan_id: uuid.UUID, data: PlanUpdate) -> Plan:
        plan = await self.get_plan_by_id(plan_id)
        for field, value in data.model_dump(exclude_unset=True).items():
            if field == "features_json" and isinstance(value, dict):
                merged = dict(plan.features_json or {})
                merged.update(value)
                plan.features_json = merged
            else:
                setattr(plan, field, value)
        await self.db.flush()
        return plan

    async def get_plan_by_code(self, code: str) -> Plan:
        stmt = select(Plan).where(Plan.code == code, Plan.deleted_at.is_(None))
        plan = (await self.db.execute(stmt)).scalar_one_or_none()
        if not plan:
            raise AppError(code="PLAN_NOT_FOUND", message=f"Plan '{code}' not found.", status_code=404)
        return plan

    async def create_promo_code(self, data: PromoCodeCreate) -> PromoCode:
        promo = PromoCode(
            code=data.code.upper().strip(),
            discount_percent=data.discount_percent,
            discount_tiyin=data.discount_tiyin,
            max_redemptions=data.max_redemptions,
            expires_at=data.expires_at,
        )
        self.db.add(promo)
        await self.db.flush()
        return promo

    async def _redeem_promo_code(self, code: str, base_price_tiyin: int) -> tuple[PromoCode, int]:
        stmt = select(PromoCode).where(PromoCode.code == code.upper().strip(), PromoCode.is_active.is_(True))
        promo = (await self.db.execute(stmt)).scalar_one_or_none()
        if not promo:
            raise AppError(code="PROMO_INVALID", message="Promo code not found or inactive.", status_code=400)
        if promo.times_redeemed >= promo.max_redemptions:
            raise AppError(code="PROMO_EXHAUSTED", message="Promo code redemption limit reached.", status_code=400)
        if promo.expires_at:
            exp = promo.expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if utcnow() > exp:
                raise AppError(code="PROMO_EXPIRED", message="Promo code has expired.", status_code=400)

        discount = 0
        if promo.discount_percent > 0:
            discount += (base_price_tiyin * promo.discount_percent) // 100
        discount += promo.discount_tiyin
        discount = min(discount, base_price_tiyin)

        promo.times_redeemed += 1
        await self.db.flush()
        return promo, discount

    # ── Subscriptions & State Machine ────────────────────────────────────

    async def create_subscription(
        self,
        user_id: uuid.UUID,
        plan_code: str,
        provider: str,
        promo_code: str | None = None,
    ) -> Subscription:
        plan = await self.get_plan_by_code(plan_code)
        now = utcnow()
        applied_promo = None
        if promo_code:
            promo, discount_tiyin = await self._redeem_promo_code(promo_code, plan.price_tiyin)
            applied_promo = promo.code
            if discount_tiyin > 0:
                self.db.add(
                    LedgerEntry(
                        user_id=user_id,
                        provider=provider,
                        provider_tx_id=f"promo:{promo.code}:{uuid.uuid4().hex[:8]}",
                        entry_type="discount",
                        amount_tiyin=-discount_tiyin,
                        currency=plan.currency,
                        metadata_json={"promo_code": promo.code},
                    )
                )

        initial_status = (
            SubscriptionStatus.TRIAL.value
            if (plan.trial_days > 0 or plan.price_tiyin > 0)
            else SubscriptionStatus.ACTIVE.value
        )
        period_days = plan.trial_days if plan.trial_days > 0 else plan.billing_period_days

        sub = Subscription(
            user_id=user_id,
            plan_id=plan.id,
            status=initial_status,
            provider=provider,
            current_period_start=now,
            current_period_end=now + timedelta(days=period_days),
            promo_code_applied=applied_promo,
        )
        self.db.add(sub)
        await self.db.flush()
        return sub

    async def transition_subscription(
        self,
        subscription_id: uuid.UUID,
        target_status: SubscriptionStatus,
    ) -> Subscription:
        sub = await self.get_subscription(subscription_id)
        if not sub:
            raise AppError(code="SUBSCRIPTION_NOT_FOUND", message="Subscription not found.", status_code=404)

        allowed = SUBSCRIPTION_TRANSITIONS.get(sub.status, set())
        if target_status.value not in allowed:
            raise AppError(
                code="INVALID_SUBSCRIPTION_TRANSITION",
                message=f"Cannot transition subscription from '{sub.status}' to '{target_status.value}'.",
                status_code=400,
            )

        now = utcnow()
        sub.status = target_status.value
        if target_status == SubscriptionStatus.GRACE:
            sub.grace_until = now + timedelta(days=self.settings.BILLING_GRACE_DAYS)
        elif target_status == SubscriptionStatus.CANCELED:
            sub.canceled_at = now
        elif target_status == SubscriptionStatus.ACTIVE:
            sub.grace_until = None
            sub.canceled_at = None
        await self.db.flush()
        return sub

    async def get_subscription(self, subscription_id: uuid.UUID) -> Subscription | None:
        stmt = select(Subscription).where(Subscription.id == subscription_id, Subscription.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def list_user_subscriptions(self, user_id: uuid.UUID) -> list[Subscription]:
        stmt = select(Subscription).where(Subscription.user_id == user_id, Subscription.deleted_at.is_(None))
        return list((await self.db.execute(stmt)).scalars().all())

    # ── Idempotent Signature-Verified Webhooks ───────────────────────────

    async def process_payment_webhook(
        self,
        provider_name: str,
        raw_body: bytes,
        signature: str | None,
        payload: WebhookPayload,
    ) -> WebhookResponse:
        adapter = get_payment_provider(provider_name)
        adapter.verify_signature(raw_body, signature)

        # Idempotency check on (provider, provider_event_id)
        existing_evt = (
            await self.db.execute(
                select(PaymentWebhookEvent).where(
                    PaymentWebhookEvent.provider == adapter.name,
                    PaymentWebhookEvent.provider_event_id == payload.event_id,
                )
            )
        ).scalar_one_or_none()

        sub = await self.get_subscription(payload.subscription_id)
        if not sub:
            raise AppError(code="SUBSCRIPTION_NOT_FOUND", message="Subscription not found.", status_code=404)

        if existing_evt:
            return WebhookResponse(
                provider=adapter.name,
                event_id=payload.event_id,
                already_processed=True,
                subscription_status=sub.status,
                ledger_entry_id=None,
            )

        webhook_record = PaymentWebhookEvent(
            provider=adapter.name,
            provider_event_id=payload.event_id,
            payload_json=payload.model_dump(mode="json"),
            processed_status="processed",
        )
        self.db.add(webhook_record)

        ledger_entry: LedgerEntry | None = None
        if payload.event_type == "payment_succeeded":
            if sub.status != SubscriptionStatus.ACTIVE.value:
                await self.transition_subscription(sub.id, SubscriptionStatus.ACTIVE)
            sub.current_period_end = utcnow() + timedelta(days=30)
            ledger_entry = LedgerEntry(
                user_id=sub.user_id,
                subscription_id=sub.id,
                provider=adapter.name,
                provider_tx_id=payload.provider_tx_id,
                entry_type="charge",
                amount_tiyin=payload.amount_tiyin,
                currency="UZS",
                metadata_json={"event_id": payload.event_id},
            )
            self.db.add(ledger_entry)

        elif payload.event_type == "payment_failed":
            if sub.status in {SubscriptionStatus.TRIAL.value, SubscriptionStatus.ACTIVE.value}:
                await self.transition_subscription(sub.id, SubscriptionStatus.GRACE)
            elif sub.status == SubscriptionStatus.GRACE.value:
                await self.transition_subscription(sub.id, SubscriptionStatus.PAST_DUE)

        elif payload.event_type == "refund":
            ledger_entry = LedgerEntry(
                user_id=sub.user_id,
                subscription_id=sub.id,
                provider=adapter.name,
                provider_tx_id=payload.provider_tx_id,
                entry_type="refund",
                amount_tiyin=-payload.amount_tiyin,
                currency="UZS",
                metadata_json={"event_id": payload.event_id},
            )
            self.db.add(ledger_entry)
            if sub.status != SubscriptionStatus.CANCELED.value:
                await self.transition_subscription(sub.id, SubscriptionStatus.CANCELED)

        await self.db.flush()
        return WebhookResponse(
            provider=adapter.name,
            event_id=payload.event_id,
            already_processed=False,
            subscription_status=sub.status,
            ledger_entry_id=ledger_entry.id if ledger_entry else None,
        )

    async def list_ledger_entries(self, user_id: uuid.UUID) -> list[LedgerEntry]:
        stmt = (
            select(LedgerEntry)
            .where(LedgerEntry.user_id == user_id)
            .order_by(LedgerEntry.created_at.desc())
        )
        return list((await self.db.execute(stmt)).scalars().all())

    # ── B2B Seat-Based Licenses ──────────────────────────────────────────

    async def create_b2b_license(self, data: LicenseCreateRequest) -> License:
        plan = await self.get_plan_by_code(data.plan_code)
        lic = License(
            school_id=data.school_id,
            plan_id=plan.id,
            total_seats=data.total_seats,
            assigned_user_ids=[],
            valid_until=utcnow() + timedelta(days=data.valid_days),
            status="active",
        )
        self.db.add(lic)
        await self.db.flush()
        return lic

    async def assign_license_seat(self, license_id: uuid.UUID, user_id: uuid.UUID) -> License:
        stmt = select(License).where(License.id == license_id, License.deleted_at.is_(None))
        lic = (await self.db.execute(stmt)).scalar_one_or_none()
        if not lic:
            raise AppError(code="LICENSE_NOT_FOUND", message="B2B license not found.", status_code=404)
        uid_str = str(user_id)
        current = list(lic.assigned_user_ids)
        if uid_str in current:
            return lic
        if len(current) >= lic.total_seats:
            raise AppError(code="LICENSE_SEATS_FULL", message="No available seats on this B2B license.", status_code=409)
        current.append(uid_str)
        lic.assigned_user_ids = current
        await self.db.flush()
        return lic

    # ── Card-to-Card Manual Payment Receipts ─────────────────────────────

    async def _get_admin_telegram_chat_id(self) -> str:
        from app.modules.admin_cms.service import AdminCMSService

        admin_svc = AdminCMSService(self.db)
        saved = await admin_svc.get_system_setting("admin_telegram_chat_id", "")
        return (saved or self.settings.ADMIN_TELEGRAM_CHAT_ID or "").strip()

    async def create_manual_receipt(
        self,
        *,
        user_id: uuid.UUID,
        plan_id: uuid.UUID,
        filename: str,
        content_type: str,
        file_bytes: bytes,
        user_note: str | None = None,
    ) -> ManualReceiptOut:
        plan = await self.get_plan_by_id(plan_id)
        if not file_bytes:
            raise AppError(code="EMPTY_RECEIPT_FILE", message="Chek fayli bo'sh bo'lishi mumkin emas.", status_code=400)
        if len(file_bytes) > 10 * 1024 * 1024:
            raise AppError(
                code="RECEIPT_FILE_TOO_LARGE",
                message="Chek fayli hajmi 10 MB dan oshmasligi kerak.",
                status_code=413,
            )

        is_jpeg = file_bytes.startswith(b"\xff\xd8\xff")
        is_png = file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        is_pdf = file_bytes.startswith(b"%PDF")
        is_webp = len(file_bytes) >= 12 and file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP"
        if not (is_jpeg or is_png or is_pdf or is_webp):
            raise AppError(
                code="INVALID_RECEIPT_FORMAT",
                message="Faqat JPEG, PNG, WebP yoki PDF formatidagi to'lov cheklari qabul qilinadi.",
                status_code=400,
            )

        canonical_ct = (
            "image/jpeg"
            if is_jpeg
            else "image/png"
            if is_png
            else "image/webp"
            if is_webp
            else "application/pdf"
        )

        file_sha256 = hashlib.sha256(file_bytes).hexdigest()
        dup_stmt = select(ManualPaymentReceipt).where(
            ManualPaymentReceipt.file_sha256 == file_sha256,
            ManualPaymentReceipt.deleted_at.is_(None),
        )
        if (await self.db.execute(dup_stmt)).scalar_one_or_none() is not None:
            raise AppError(
                code="DUPLICATE_RECEIPT_FILE",
                message="Bu to'lov cheki fayli avval yuklangan.",
                status_code=409,
            )

        payment_reference_code = f"SW-{secrets.token_hex(4).upper()}"
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", filename or "receipt.bin")[:80]
        object_key = f"receipts/{user_id}/{uuid.uuid4().hex}_{safe_name}"

        storage = StorageService()
        storage.upload_bytes(key=object_key, data=file_bytes, content_type=canonical_ct)

        receipt = ManualPaymentReceipt(
            user_id=user_id,
            plan_id=plan.id,
            amount_tiyin=plan.price_tiyin,
            card_number_snapshot=self.settings.PAYMENT_CARD_NUMBER,
            receipt_object_key=object_key,
            receipt_content_type=canonical_ct,
            file_sha256=file_sha256,
            payment_reference_code=payment_reference_code,
            status="pending",
            user_note=user_note,
        )
        self.db.add(receipt)
        await self.db.flush()

        # Fetch user info via IdentityService interface for Telegram caption
        from app.modules.identity.service import IdentityService

        user = await IdentityService(self.db).get_user_by_id(user_id)
        amount_uzs = plan.price_tiyin // 100
        contact = (
            user.email
            or (f"@{user.telegram_username}" if user and user.telegram_username else None)
            or (user.phone if user else None)
            or str(user_id)
        )
        caption = (
            f"💳 Yangi to'lov cheki!\n"
            f"Referens: {payment_reference_code}\n"
            f"Foydalanuvchi: {user.full_name if user else 'Noma’lum'} ({contact})\n"
            f"Tarif: {plan.name}\n"
            f"Summa: {amount_uzs:,} UZS\n"
            f"Chek ID: {receipt.id}"
        )
        if user_note:
            caption += f"\nIzoh: {user_note[:200]}"

        admin_chat_id = await self._get_admin_telegram_chat_id()
        if admin_chat_id:
            msg_id = await send_receipt_to_admin_telegram(
                chat_id=admin_chat_id,
                caption=caption,
                file_bytes=file_bytes,
                filename=safe_name,
                content_type=receipt.receipt_content_type,
                receipt_id=receipt.id,
            )
            if msg_id is not None:
                receipt.telegram_message_id = msg_id
                await self.db.flush()

        return self._serialize_receipt(receipt, plan=plan, user=user, storage=storage)

    def _serialize_receipt(
        self,
        receipt: ManualPaymentReceipt,
        *,
        plan: Plan | None = None,
        user: Any | None = None,
        storage: StorageService | None = None,
    ) -> ManualReceiptOut:
        store = storage or StorageService()
        return ManualReceiptOut(
            id=receipt.id,
            user_id=receipt.user_id,
            plan_id=receipt.plan_id,
            amount_tiyin=receipt.amount_tiyin,
            amount_uzs=receipt.amount_tiyin // 100,
            card_number_snapshot=receipt.card_number_snapshot,
            receipt_object_key=receipt.receipt_object_key,
            receipt_content_type=receipt.receipt_content_type,
            file_sha256=receipt.file_sha256,
            payment_reference_code=receipt.payment_reference_code,
            receipt_url=store.get_presigned_url(receipt.receipt_object_key),
            status=receipt.status,
            user_note=receipt.user_note,
            admin_note=receipt.admin_note,
            reviewed_by_user_id=receipt.reviewed_by_user_id,
            reviewed_at=receipt.reviewed_at,
            telegram_message_id=receipt.telegram_message_id,
            created_at=receipt.created_at,
            plan_name=plan.name if plan else None,
            plan_code=plan.code if plan else None,
            user_full_name=user.full_name if user else None,
            user_email=user.email if user else None,
        )

    async def list_user_receipts(self, user_id: uuid.UUID) -> list[ManualReceiptOut]:
        stmt = (
            select(ManualPaymentReceipt)
            .where(ManualPaymentReceipt.user_id == user_id, ManualPaymentReceipt.deleted_at.is_(None))
            .order_by(ManualPaymentReceipt.created_at.desc())
        )
        receipts = list((await self.db.execute(stmt)).scalars().all())
        plans_map = {p.id: p for p in await self.list_all_plans()}
        storage = StorageService()
        return [self._serialize_receipt(r, plan=plans_map.get(r.plan_id), storage=storage) for r in receipts]

    async def list_all_receipts(self, status: str | None = None, limit: int = 100) -> list[ManualReceiptOut]:
        stmt = select(ManualPaymentReceipt).where(ManualPaymentReceipt.deleted_at.is_(None))
        if status:
            stmt = stmt.where(ManualPaymentReceipt.status == status)
        stmt = stmt.order_by(ManualPaymentReceipt.created_at.desc()).limit(limit)
        receipts = list((await self.db.execute(stmt)).scalars().all())

        plans_map = {p.id: p for p in await self.list_all_plans()}
        from app.modules.identity.service import IdentityService

        users_map = await IdentityService(self.db).get_users_by_ids(list({r.user_id for r in receipts}))
        storage = StorageService()
        return [
            self._serialize_receipt(
                r,
                plan=plans_map.get(r.plan_id),
                user=users_map.get(r.user_id),
                storage=storage,
            )
            for r in receipts
        ]

    async def _lock_pending_receipt(self, receipt_id: uuid.UUID) -> ManualPaymentReceipt:
        """Load a pending receipt and lock its row, so two admins cannot process it at once."""
        stmt = (
            select(ManualPaymentReceipt)
            .where(ManualPaymentReceipt.id == receipt_id, ManualPaymentReceipt.deleted_at.is_(None))
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        receipt = (await self.db.execute(stmt)).scalar_one_or_none()
        if not receipt:
            raise AppError(code="RECEIPT_NOT_FOUND", message="Payment receipt not found.", status_code=404)
        if receipt.status != "pending":
            raise AppError(
                code="RECEIPT_ALREADY_PROCESSED",
                message=f"Receipt is already '{receipt.status}'.",
                status_code=400,
            )
        return receipt

    async def _paid_until(self, user_id: uuid.UUID, now: datetime) -> datetime:
        """End of the time the user has already paid for, or `now` when there is none.

        Trials and free plans are ignored: users can create those themselves without paying.
        """
        stmt = (
            select(func.max(Subscription.current_period_end))
            .join(Plan, Plan.id == Subscription.plan_id)
            .where(
                Subscription.user_id == user_id,
                Subscription.status == SubscriptionStatus.ACTIVE.value,
                Subscription.deleted_at.is_(None),
                Plan.price_tiyin > 0,
            )
        )
        paid_until = _as_utc((await self.db.execute(stmt)).scalar_one_or_none())
        return max(now, paid_until) if paid_until else now

    async def approve_manual_receipt(
        self,
        receipt_id: uuid.UUID,
        reviewer_id: uuid.UUID | None = None,
        admin_note: str | None = None,
    ) -> ManualReceiptOut:
        receipt = await self._lock_pending_receipt(receipt_id)

        now = utcnow()
        receipt.status = "approved"
        receipt.reviewed_by_user_id = reviewer_id
        receipt.reviewed_at = now
        if admin_note is not None:
            receipt.admin_note = admin_note

        plan = await self.get_plan_by_id(receipt.plan_id)
        is_topup = plan.tier == "topup" or bool((plan.features_json or {}).get("is_topup"))

        from app.modules.identity.models import User

        # Lock the learner too: two different receipts must not overwrite each other's minutes or days.
        user = (
            await self.db.execute(
                select(User)
                .where(User.id == receipt.user_id, User.deleted_at.is_(None))
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        ).scalar_one_or_none()

        if is_topup:
            added_min = int((plan.features_json or {}).get("bonus_minutes") or 60)
            if user:
                user.bonus_minutes = int(user.bonus_minutes or 0) + added_min
            ledger = LedgerEntry(
                user_id=receipt.user_id,
                subscription_id=None,
                provider="manual_card",
                provider_tx_id=f"manual_rcpt:{receipt.id}",
                entry_type="charge",
                amount_tiyin=receipt.amount_tiyin,
                currency=plan.currency,
                metadata_json={
                    "receipt_id": str(receipt.id),
                    "plan_code": plan.code,
                    "plan_name": plan.name,
                    "bonus_minutes": added_min,
                },
            )
            self.db.add(ledger)
            await self.db.flush()

            if user and user.telegram_id:
                await send_telegram_text(
                    user.telegram_id,
                    f"To'lovingiz tasdiqlandi! +{added_min} kuymas daqiqa hisobingizga qo'shildi. Omad!",
                )
            return self._serialize_receipt(receipt, plan=plan, user=user)

        period_days = plan.billing_period_days if plan.billing_period_days > 0 else 30
        # An early renewal extends the days already paid for instead of replacing them.
        period_end = await self._paid_until(receipt.user_id, now) + timedelta(days=period_days)

        # Activate existing subscription or create a new active subscription
        sub_stmt = (
            select(Subscription)
            .where(Subscription.user_id == receipt.user_id, Subscription.deleted_at.is_(None))
            .order_by(Subscription.created_at.desc())
            .limit(1)
        )
        sub = (await self.db.execute(sub_stmt)).scalar_one_or_none()
        if sub is None:
            sub = Subscription(
                user_id=receipt.user_id,
                plan_id=plan.id,
                status=SubscriptionStatus.ACTIVE.value,
                provider="manual_card",
                current_period_start=now,
                current_period_end=period_end,
            )
            self.db.add(sub)
            await self.db.flush()
        else:
            sub.plan_id = plan.id
            sub.status = SubscriptionStatus.ACTIVE.value
            sub.provider = "manual_card"
            sub.current_period_start = now
            sub.current_period_end = period_end
            sub.grace_until = None
            sub.canceled_at = None

        # Append immutable LedgerEntry
        ledger = LedgerEntry(
            user_id=receipt.user_id,
            subscription_id=sub.id,
            provider="manual_card",
            provider_tx_id=f"manual_rcpt:{receipt.id}",
            entry_type="charge",
            amount_tiyin=receipt.amount_tiyin,
            currency=plan.currency,
            metadata_json={"receipt_id": str(receipt.id), "plan_code": plan.code, "plan_name": plan.name},
        )
        self.db.add(ledger)
        await self.db.flush()

        # Notify learner via Telegram if linked
        if user and user.telegram_id:
            await send_telegram_text(
                user.telegram_id,
                f"To'lovingiz tasdiqlandi! '{plan.name}' tarifi {period_end:%d.%m.%Y} gacha faol. Omad!",
            )

        return self._serialize_receipt(receipt, plan=plan, user=user)

    async def reject_manual_receipt(
        self,
        receipt_id: uuid.UUID,
        reviewer_id: uuid.UUID | None = None,
        admin_note: str | None = None,
    ) -> ManualReceiptOut:
        receipt = await self._lock_pending_receipt(receipt_id)

        receipt.status = "rejected"
        receipt.reviewed_by_user_id = reviewer_id
        receipt.reviewed_at = utcnow()
        receipt.admin_note = admin_note
        await self.db.flush()

        plan = await self.get_plan_by_id(receipt.plan_id)
        from app.modules.identity.service import IdentityService

        user = await IdentityService(self.db).get_user_by_id(receipt.user_id)
        if user and user.telegram_id:
            reason_txt = f" Sabab: {admin_note}" if admin_note else ""
            await send_telegram_text(
                user.telegram_id,
                f"❌ To'lov chekingiz rad etildi.{reason_txt} Iltimos, qayta tekshirib yuboring.",
            )

        return self._serialize_receipt(receipt, plan=plan, user=user)

    # ── Cross-module helpers for Admin, Dashboard, AI Kill Switch ────────

    async def assign_plan_to_user(
        self,
        user_id: uuid.UUID,
        plan_id: uuid.UUID | None,
        duration_days: int | None = None,
    ) -> Subscription | None:
        now = utcnow()
        existing_subs = await self.list_user_subscriptions(user_id)
        if plan_id is None:
            for sub in existing_subs:
                if sub.status != SubscriptionStatus.CANCELED.value:
                    sub.status = SubscriptionStatus.CANCELED.value
                    sub.canceled_at = now
            await self.db.flush()
            return None

        plan = await self.get_plan_by_id(plan_id)
        period_days = (
            duration_days
            if duration_days is not None and duration_days > 0
            else (plan.billing_period_days if plan.billing_period_days > 0 else 30)
        )
        if existing_subs:
            sub = existing_subs[0]
            sub.plan_id = plan.id
            sub.status = SubscriptionStatus.ACTIVE.value
            sub.provider = "admin_manual"
            sub.current_period_start = now
            sub.current_period_end = now + timedelta(days=period_days)
            sub.grace_until = None
            sub.canceled_at = None
        else:
            sub = Subscription(
                user_id=user_id,
                plan_id=plan.id,
                status=SubscriptionStatus.ACTIVE.value,
                provider="admin_manual",
                current_period_start=now,
                current_period_end=now + timedelta(days=period_days),
            )
            self.db.add(sub)
        await self.db.flush()
        return sub

    async def get_active_subscription_for_user(self, user_id: uuid.UUID) -> dict[str, Any] | None:
        now = utcnow()
        stmt = (
            select(Subscription)
            .where(
                Subscription.user_id == user_id,
                Subscription.status.in_([SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIAL.value]),
                Subscription.deleted_at.is_(None),
            )
            .order_by(Subscription.current_period_end.desc())
        )
        subs = list((await self.db.execute(stmt)).scalars().all())
        expired_any = False
        for sub in subs:
            if _is_subscription_expired(sub, now):
                sub.status = SubscriptionStatus.EXPIRED.value
                expired_any = True
                continue
            plan = await self.get_plan_by_id(sub.plan_id)
            if sub.status == SubscriptionStatus.TRIAL.value and plan.trial_days <= 0:
                continue
            if expired_any:
                await self.db.flush()
            return {
                "subscription_id": str(sub.id),
                "plan_id": str(plan.id),
                "code": plan.code,
                "name": plan.name,
                "tier": plan.tier,
                "status": sub.status,
                "current_period_start": sub.current_period_start.isoformat() if sub.current_period_start else None,
                "current_period_end": sub.current_period_end.isoformat(),
            }
        if expired_any:
            await self.db.flush()
        return None

    async def get_active_subscriptions_by_user_ids(self, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        if not user_ids:
            return {}
        now = utcnow()
        stmt = (
            select(Subscription)
            .where(
                Subscription.user_id.in_(user_ids),
                Subscription.status.in_([SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIAL.value]),
                Subscription.deleted_at.is_(None),
            )
            .order_by(Subscription.current_period_end.desc())
        )
        subs = list((await self.db.execute(stmt)).scalars().all())
        plans_map = {p.id: p for p in await self.list_all_plans()}
        result: dict[uuid.UUID, dict[str, Any]] = {}
        expired_any = False
        for sub in subs:
            if _is_subscription_expired(sub, now):
                sub.status = SubscriptionStatus.EXPIRED.value
                expired_any = True
                continue
            if sub.user_id not in result:
                plan = plans_map.get(sub.plan_id)
                if sub.status == SubscriptionStatus.TRIAL.value and (not plan or plan.trial_days <= 0):
                    continue
                result[sub.user_id] = {
                    "subscription_id": str(sub.id),
                    "plan_id": str(sub.plan_id),
                    "code": plan.code if plan else "unknown",
                    "name": plan.name if plan else "Unknown",
                    "tier": plan.tier if plan else "freemium",
                    "status": sub.status,
                    "current_period_start": sub.current_period_start.isoformat() if sub.current_period_start else None,
                    "current_period_end": sub.current_period_end.isoformat(),
                }
        if expired_any:
            await self.db.flush()
        return result

    async def is_user_premium(self, user_id: uuid.UUID) -> bool:
        active = await self.get_active_subscription_for_user(user_id)
        return bool(active and active.get("tier") in {"premium", "b2b"})

    async def get_revenue_and_subscription_stats(self) -> dict[str, Any]:
        now = utcnow()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now - timedelta(days=30)
        fourteen_days_ago = today_start - timedelta(days=13)

        pending_receipts = int(
            (
                await self.db.execute(
                    select(func.count(ManualPaymentReceipt.id)).where(
                        ManualPaymentReceipt.status == "pending",
                        ManualPaymentReceipt.deleted_at.is_(None),
                    )
                )
            ).scalar_one()
            or 0
        )

        daily_tiyin = int(
            (
                await self.db.execute(
                    select(func.coalesce(func.sum(LedgerEntry.amount_tiyin), 0)).where(
                        LedgerEntry.entry_type == "charge",
                        LedgerEntry.created_at >= today_start,
                    )
                )
            ).scalar_one()
            or 0
        )
        monthly_tiyin = int(
            (
                await self.db.execute(
                    select(func.coalesce(func.sum(LedgerEntry.amount_tiyin), 0)).where(
                        LedgerEntry.entry_type == "charge",
                        LedgerEntry.created_at >= month_start,
                    )
                )
            ).scalar_one()
            or 0
        )

        # Active premium/b2b users
        premium_plan_ids = [
            p.id for p in await self.list_all_plans() if p.tier in {"premium", "b2b"}
        ]
        premium_users = 0
        if premium_plan_ids:
            premium_users = int(
                (
                    await self.db.execute(
                        select(func.count(func.distinct(Subscription.user_id))).where(
                            Subscription.plan_id.in_(premium_plan_ids),
                            Subscription.status.in_([SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIAL.value]),
                            Subscription.current_period_end >= now,
                            Subscription.deleted_at.is_(None),
                        )
                    )
                ).scalar_one()
                or 0
            )

        # Daily revenue series for last 14 days (Toshkent UTC+5 aligned)
        tashkent_offset = timedelta(hours=5)
        now_tashkent = now + tashkent_offset
        today_tk_date = now_tashkent.date()
        yesterday_tk_date = today_tk_date - timedelta(days=1)

        recent_charges = list(
            (
                await self.db.execute(
                    select(LedgerEntry.created_at, LedgerEntry.amount_tiyin).where(
                        LedgerEntry.entry_type == "charge",
                        LedgerEntry.created_at >= fourteen_days_ago,
                    )
                )
            ).all()
        )
        daily_revenue_uzs_map: dict[str, int] = {}
        payments_today_count = 0
        payments_yesterday_count = 0
        yesterday_revenue_uzs = 0
        today_tk_revenue_uzs = 0
        for created_at, amt in recent_charges:
            tk_date = (created_at + tashkent_offset).date()
            day_key = tk_date.isoformat()
            uzs_amt = int(amt) // 100
            daily_revenue_uzs_map[day_key] = daily_revenue_uzs_map.get(day_key, 0) + uzs_amt
            if tk_date == today_tk_date:
                payments_today_count += 1
                today_tk_revenue_uzs += uzs_amt
            elif tk_date == yesterday_tk_date:
                payments_yesterday_count += 1
                yesterday_revenue_uzs += uzs_amt

        # All-time approved charges & top payers
        all_charges = list(
            (
                await self.db.execute(
                    select(
                        LedgerEntry.user_id,
                        LedgerEntry.provider,
                        LedgerEntry.amount_tiyin,
                        LedgerEntry.metadata_json,
                        LedgerEntry.created_at,
                    )
                    .where(LedgerEntry.entry_type == "charge")
                    .order_by(LedgerEntry.created_at.desc())
                )
            ).all()
        )
        approved_payments_count = len(all_charges)
        total_revenue_uzs = sum(int(row[2]) // 100 for row in all_charges)

        payer_agg: dict[uuid.UUID, dict[str, Any]] = {}
        for uid, provider, amt_tiyin, meta, _created in all_charges:
            uzs_amt = int(amt_tiyin) // 100
            plan_label = (meta or {}).get("plan_name") or (meta or {}).get("plan_code") or "Premium tarif"
            if uid not in payer_agg:
                payer_agg[uid] = {
                    "user_id": uid,
                    "payments_count": 0,
                    "total_uzs": 0,
                    "provider": provider or "card_manual",
                    "services": [],
                }
            payer_agg[uid]["payments_count"] += 1
            payer_agg[uid]["total_uzs"] += uzs_amt
            if plan_label not in payer_agg[uid]["services"]:
                payer_agg[uid]["services"].append(plan_label)

        top_payers_raw = sorted(
            payer_agg.values(),
            key=lambda x: x["total_uzs"],
            reverse=True,
        )[:15]

        return {
            "pending_receipts": pending_receipts,
            "daily_revenue_uzs": today_tk_revenue_uzs or (daily_tiyin // 100),
            "yesterday_revenue_uzs": yesterday_revenue_uzs,
            "monthly_revenue_uzs": monthly_tiyin // 100,
            "total_revenue_uzs": total_revenue_uzs,
            "approved_payments_count": approved_payments_count,
            "payments_today_count": payments_today_count,
            "payments_yesterday_count": payments_yesterday_count,
            "premium_users": premium_users,
            "daily_revenue_uzs_map": daily_revenue_uzs_map,
            "top_payers_raw": top_payers_raw,
        }
