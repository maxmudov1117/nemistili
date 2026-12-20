"""Admin/CMS service interface."""

from __future__ import annotations

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.admin_cms.models import AdminAuditLog, B2BDemoLead, FeatureFlag, PromptRegistry
from app.modules.admin_cms.schemas import (
    AIControlsOut,
    AIControlsUpdateRequest,
    B2BLeadCreateRequest,
    B2BLeadUpdateRequest,
    BroadcastRequest,
    BroadcastResponse,
    FeatureFlagUpsertRequest,
    PromptCreateRequest,
)
from app.modules.analytics_events.service import AnalyticsService
from app.modules.assessment.service import AssessmentService
from app.modules.billing.service import BillingService, send_telegram_text
from app.modules.catalog.models import ContentStatus
from app.modules.catalog.service import CatalogService
from app.modules.identity.service import IdentityService
from app.modules.practice.service import PracticeService


class AdminCMSService:
    """Declared internal service interface for the `admin_cms` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()
        self.catalog = CatalogService(db)
        self.assessment = AssessmentService(db)
        self.analytics = AnalyticsService(db)
        self.identity = IdentityService(db)
        self.billing = BillingService(db)
        self.practice = PracticeService(db)

    async def record_audit(
        self,
        actor_user_id: uuid.UUID,
        action: str,
        target_type: str,
        target_id: str,
        details: dict[str, Any] | None = None,
    ) -> AdminAuditLog:
        log = AdminAuditLog(
            actor_user_id=actor_user_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details_json=details or {},
        )
        self.db.add(log)
        await self.db.flush()
        return log

    async def list_audit_logs(self, limit: int = 50) -> list[AdminAuditLog]:
        stmt = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit)
        return list((await self.db.execute(stmt)).scalars().all())

    async def transition_task_content_status(
        self,
        actor_user_id: uuid.UUID,
        task_version_id: uuid.UUID,
        new_status: ContentStatus,
    ):
        tv = await self.catalog.transition_task_version_status(task_version_id, new_status)
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="content.transition_status",
            target_type="task_version",
            target_id=str(task_version_id),
            details={"new_status": new_status.value},
        )
        return tv

    async def create_prompt_version(
        self, actor_user_id: uuid.UUID, data: PromptCreateRequest
    ) -> PromptRegistry:
        max_ver = (
            await self.db.execute(
                select(func.max(PromptRegistry.version_number)).where(
                    PromptRegistry.prompt_key == data.prompt_key
                )
            )
        ).scalar_one()
        next_ver = (max_ver or 0) + 1
        prompt = PromptRegistry(
            prompt_key=data.prompt_key,
            version_number=next_ver,
            module_code=data.module_code,
            status=data.status.value,
            system_prompt=data.system_prompt,
            metadata_json=data.metadata_json,
        )
        self.db.add(prompt)
        await self.db.flush()
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="prompt.create_version",
            target_type="prompt_registry",
            target_id=str(prompt.id),
            details={"prompt_key": data.prompt_key, "version": next_ver},
        )
        return prompt

    async def list_prompts(self) -> list[PromptRegistry]:
        stmt = select(PromptRegistry).order_by(PromptRegistry.created_at.desc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def upsert_feature_flag(
        self, actor_user_id: uuid.UUID, data: FeatureFlagUpsertRequest
    ) -> FeatureFlag:
        stmt = select(FeatureFlag).where(FeatureFlag.key == data.key)
        flag = (await self.db.execute(stmt)).scalar_one_or_none()
        if not flag:
            flag = FeatureFlag(**data.model_dump())
            self.db.add(flag)
        else:
            flag.enabled = data.enabled
            flag.rollout_percent = data.rollout_percent
            flag.description = data.description
        await self.db.flush()
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="feature_flag.upsert",
            target_type="feature_flag",
            target_id=data.key,
            details={"enabled": data.enabled, "rollout_percent": data.rollout_percent},
        )
        return flag

    async def list_feature_flags(self) -> list[FeatureFlag]:
        stmt = select(FeatureFlag).order_by(FeatureFlag.key.asc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_ai_quality_monitoring_summary(self) -> dict[str, Any]:
        calibration = await self.assessment.get_calibration_summary()
        telemetry = await self.analytics.get_ai_telemetry_summary()
        return {
            "calibration": calibration,
            "telemetry": telemetry,
        }

    # ── Persisted System Settings & AI Kill Switch ───────────────────────

    async def get_system_setting(self, key: str, default: str = "") -> str:
        stmt = select(FeatureFlag).where(FeatureFlag.key == key, FeatureFlag.deleted_at.is_(None))
        flag = (await self.db.execute(stmt)).scalar_one_or_none()
        if not flag:
            return default
        return flag.description if flag.description != "" else default

    async def get_system_flag(self, key: str) -> FeatureFlag | None:
        stmt = select(FeatureFlag).where(FeatureFlag.key == key, FeatureFlag.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def set_system_setting(self, key: str, value: str, enabled: bool = True) -> FeatureFlag:
        stmt = select(FeatureFlag).where(FeatureFlag.key == key)
        flag = (await self.db.execute(stmt)).scalar_one_or_none()
        if not flag:
            flag = FeatureFlag(key=key, enabled=enabled, rollout_percent=100, description=str(value))
            self.db.add(flag)
        else:
            flag.enabled = enabled
            flag.description = str(value)
        await self.db.flush()
        return flag

    async def get_ai_controls(self) -> AIControlsOut:
        budget_raw = await self.get_system_setting("ai_daily_budget_usd", str(self.settings.AI_DAILY_BUDGET_USD))
        try:
            daily_budget_usd = float(budget_raw)
        except ValueError:
            daily_budget_usd = float(self.settings.AI_DAILY_BUDGET_USD)

        kill_flag = await self.get_system_flag("ai_free_tier_kill_switch")
        free_tier_kill_switch = bool(kill_flag.enabled) if kill_flag else False

        limit_raw = await self.get_system_setting("ai_free_daily_limit", "3")
        try:
            free_daily_limit = int(limit_raw)
        except ValueError:
            free_daily_limit = 3

        return AIControlsOut(
            daily_budget_usd=daily_budget_usd,
            free_tier_kill_switch=free_tier_kill_switch,
            free_daily_limit=free_daily_limit,
        )

    async def update_ai_controls(
        self, actor_user_id: uuid.UUID, data: AIControlsUpdateRequest
    ) -> AIControlsOut:
        if data.daily_budget_usd is not None:
            await self.set_system_setting("ai_daily_budget_usd", str(data.daily_budget_usd), enabled=True)
        if data.free_tier_kill_switch is not None:
            await self.set_system_setting(
                "ai_free_tier_kill_switch",
                "true" if data.free_tier_kill_switch else "false",
                enabled=data.free_tier_kill_switch,
            )
        if data.free_daily_limit is not None:
            await self.set_system_setting("ai_free_daily_limit", str(data.free_daily_limit), enabled=True)

        controls = await self.get_ai_controls()
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="ai_controls.update",
            target_type="system_setting",
            target_id="ai_controls",
            details=controls.model_dump(),
        )
        return controls

    # ── B2B Demo Leads ───────────────────────────────────────────────────

    async def create_b2b_lead(self, data: B2BLeadCreateRequest) -> B2BDemoLead:
        lead = B2BDemoLead(
            name=data.name.strip(),
            organization=data.organization.strip(),
            phone=data.phone.strip(),
            students_band=data.students_band.strip(),
            status="new",
            notes=data.notes,
        )
        self.db.add(lead)
        await self.db.flush()

        admin_chat_id = (
            await self.get_system_setting("admin_telegram_chat_id", "")
            or self.settings.ADMIN_TELEGRAM_CHAT_ID
            or ""
        ).strip()
        if admin_chat_id:
            msg = (
                f"🏫 Yangi B2B Demo so'rovi!\n"
                f"Markaz: {lead.organization}\n"
                f"Mas'ul: {lead.name}\n"
                f"Telefon: {lead.phone}\n"
                f"O'quvchilar soni: {lead.students_band}"
            )
            if lead.notes:
                msg += f"\nIzoh: {lead.notes[:300]}"
            await send_telegram_text(admin_chat_id, msg)

        return lead

    async def list_b2b_leads(self, status: str | None = None) -> list[B2BDemoLead]:
        stmt = select(B2BDemoLead).where(B2BDemoLead.deleted_at.is_(None))
        if status:
            stmt = stmt.where(B2BDemoLead.status == status)
        stmt = stmt.order_by(B2BDemoLead.created_at.desc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def update_b2b_lead(
        self, actor_user_id: uuid.UUID, lead_id: uuid.UUID, data: B2BLeadUpdateRequest
    ) -> B2BDemoLead:
        stmt = select(B2BDemoLead).where(B2BDemoLead.id == lead_id, B2BDemoLead.deleted_at.is_(None))
        lead = (await self.db.execute(stmt)).scalar_one_or_none()
        if not lead:
            raise AppError(code="LEAD_NOT_FOUND", message="B2B lead not found.", status_code=404)
        if data.status is not None:
            lead.status = data.status
        if data.notes is not None:
            lead.notes = data.notes
        await self.db.flush()
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="b2b_lead.update",
            target_type="b2b_lead",
            target_id=str(lead.id),
            details={"status": lead.status},
        )
        return lead

    # ── Admin Analytics, Users, Broadcast & Reminders ────────────────────

    async def get_admin_analytics(self) -> dict[str, Any]:
        user_stats = await self.identity.get_user_stats()
        billing_stats = await self.billing.get_revenue_and_subscription_stats()
        attempt_stats = await self.practice.get_attempt_stats()
        ai_today = await self.analytics.get_today_ai_usage()

        total_users = int(user_stats["total_users"])
        premium_users = int(billing_stats["premium_users"])
        free_users = max(0, total_users - premium_users)

        today = (utcnow() + timedelta(hours=5)).date()
        yesterday = today - timedelta(days=1)
        daily_signups: dict[str, int] = user_stats["daily_signups"]  # type: ignore[assignment]
        daily_rev: dict[str, int] = billing_stats["daily_revenue_uzs_map"]
        daily_att: dict[str, int] = attempt_stats["daily_attempts"]

        daily_series = []
        for offset_days in range(13, -1, -1):
            day_str = (today - timedelta(days=offset_days)).isoformat()
            daily_series.append(
                {
                    "date": day_str,
                    "users": int(daily_signups.get(day_str, 0)),
                    "revenue_uzs": int(daily_rev.get(day_str, 0)),
                    "attempts": int(daily_att.get(day_str, 0)),
                }
            )

        today_str = today.isoformat()
        yesterday_str = yesterday.isoformat()
        new_users_yesterday = int(daily_signups.get(yesterday_str, 0))
        attempts_today = int(daily_att.get(today_str, 0))
        attempts_yesterday = int(daily_att.get(yesterday_str, 0))
        active_users_7d = sum(
            int(daily_signups.get((today - timedelta(days=i)).isoformat(), 0))
            for i in range(7)
        )

        # Hydrate top payers with user full_name and email
        top_payers_hydrated = []
        for row in billing_stats.get("top_payers_raw", []):
            payer_user = await self.identity.get_user_by_id(row["user_id"])
            top_payers_hydrated.append(
                {
                    "user_id": str(row["user_id"]),
                    "full_name": (payer_user.full_name if payer_user and payer_user.full_name else "Foydalanuvchi"),
                    "email": (
                        payer_user.email
                        if payer_user and payer_user.email
                        else (f"@{payer_user.telegram_username}" if payer_user and payer_user.telegram_username else "—")
                    ),
                    "payments_count": int(row["payments_count"]),
                    "total_uzs": int(row["total_uzs"]),
                    "provider": str(row["provider"]),
                    "services": ", ".join(row["services"][:3]) if row["services"] else "Premium tarif",
                }
            )

        return {
            "summary": {
                "total_users": total_users,
                "new_users_today": int(user_stats["new_users_today"]),
                "new_users_yesterday": new_users_yesterday,
                "new_users_month": int(user_stats["new_users_month"]),
                "dau": int(user_stats["dau"]),
                "dau_yesterday": new_users_yesterday,
                "active_users_7d": max(int(user_stats["dau"]), active_users_7d),
                "mau": int(user_stats["mau"]),
                "premium_users": premium_users,
                "free_users": free_users,
                "daily_revenue_uzs": int(billing_stats["daily_revenue_uzs"]),
                "yesterday_revenue_uzs": int(billing_stats.get("yesterday_revenue_uzs", 0)),
                "monthly_revenue_uzs": int(billing_stats["monthly_revenue_uzs"]),
                "total_revenue_uzs": int(billing_stats.get("total_revenue_uzs", 0)),
                "approved_payments_count": int(billing_stats.get("approved_payments_count", 0)),
                "payments_today": int(billing_stats.get("payments_today_count", 0)),
                "payments_yesterday": int(billing_stats.get("payments_yesterday_count", 0)),
                "pending_receipts": int(billing_stats["pending_receipts"]),
                "total_attempts": int(attempt_stats["total_attempts"]),
                "attempts_today": attempts_today,
                "attempts_yesterday": attempts_yesterday,
                "ai_cost_today_usd": float(ai_today["ai_cost_today_usd"]),
                "ai_tokens_today": int(ai_today["ai_tokens_today"]),
            },
            "daily_series": daily_series,
            "top_payers": top_payers_hydrated,
        }

    async def list_admin_users(
        self,
        q: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        users, total = await self.identity.list_users_paginated(q=q, limit=limit, offset=offset)
        user_ids = [u.id for u in users]
        subs_map = await self.billing.get_active_subscriptions_by_user_ids(user_ids)
        attempts_map = await self.practice.get_latest_attempts_by_user_ids(user_ids)

        items = []
        for u in users:
            items.append(
                {
                    "id": str(u.id),
                    "full_name": u.full_name,
                    "email": u.email,
                    "phone": u.phone,
                    "telegram_id": u.telegram_id,
                    "telegram_username": u.telegram_username,
                    "roles": list(u.roles),
                    "target_cefr_level": u.target_cefr_level,
                    "target_exam_date": u.target_exam_date.isoformat() if u.target_exam_date else None,
                    "is_active": u.is_active,
                    "created_at": u.created_at.isoformat(),
                    "active_plan": subs_map.get(u.id),
                    "last_activity": attempts_map.get(u.id),
                }
            )
        return {"items": items, "total": total, "limit": limit, "offset": offset}

    async def update_user_plan_admin(
        self,
        actor_user_id: uuid.UUID,
        target_user_id: uuid.UUID,
        plan_id: uuid.UUID | None,
    ) -> dict[str, Any]:
        user = await self.identity.get_user_by_id(target_user_id)
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="User not found.", status_code=404)
        sub = await self.billing.assign_plan_to_user(target_user_id, plan_id)
        await self.record_audit(
            actor_user_id=actor_user_id,
            action="user.plan.update",
            target_type="user",
            target_id=str(target_user_id),
            details={"plan_id": str(plan_id) if plan_id else None},
        )
        return {
            "user_id": str(target_user_id),
            "plan_id": str(plan_id) if plan_id else None,
            "subscription_status": sub.status if sub else "revoked",
        }

    async def send_telegram_broadcast(
        self,
        actor_user_id: uuid.UUID,
        data: BroadcastRequest,
    ) -> BroadcastResponse:
        cefr_filter = data.segment.upper() if data.segment in {"b1", "b2"} else None
        candidates = await self.identity.list_users_with_telegram(cefr_level=cefr_filter)

        if data.segment in {"free", "premium"}:
            subs_map = await self.billing.get_active_subscriptions_by_user_ids([u.id for u in candidates])
            filtered = []
            for u in candidates:
                sub = subs_map.get(u.id)
                is_prem = bool(sub and sub.get("tier") in {"premium", "b2b"})
                if data.segment == "premium" and is_prem:
                    filtered.append(u)
                elif data.segment == "free" and not is_prem:
                    filtered.append(u)
            candidates = filtered

        sent = 0
        failed = 0
        for u in candidates:
            if not u.telegram_id:
                continue
            msg_id = await send_telegram_text(u.telegram_id, data.message)
            if msg_id is not None:
                sent += 1
            else:
                failed += 1

        await self.record_audit(
            actor_user_id=actor_user_id,
            action="admin.broadcast",
            target_type="telegram_broadcast",
            target_id=data.segment,
            details={"targeted": len(candidates), "sent": sent, "failed": failed},
        )
        return BroadcastResponse(
            segment=data.segment,
            targeted=len(candidates),
            sent=sent,
            failed=failed,
        )

    async def send_exam_countdown_reminders(self, actor_user_id: uuid.UUID) -> dict[str, int]:
        today = utcnow().date()
        users = await self.identity.list_users_with_upcoming_exam_and_telegram(today)
        sent = 0
        for u in users:
            if not u.telegram_id or not u.target_exam_date:
                continue
            days = (u.target_exam_date - today).days
            msg = f"Imtihongacha {days} kun qoldi — bugun 1 ta Sprechen mashqi qiling!"
            msg_id = await send_telegram_text(u.telegram_id, msg)
            if msg_id is not None:
                sent += 1

        await self.record_audit(
            actor_user_id=actor_user_id,
            action="admin.reminders.exam_countdown",
            target_type="reminder",
            target_id=today.isoformat(),
            details={"targeted": len(users), "sent": sent},
        )
        return {"targeted": len(users), "sent": sent}
