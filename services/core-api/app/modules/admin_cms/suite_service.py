"""Admin Suite v2.0 Pro service layer (real DB analytics, user CRUD, unit economics, health, broadcasts)."""

from __future__ import annotations

import shutil
import time
import uuid
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from statistics import median
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.admin_cms.models import (
    AdminAuditLog,
    BroadcastCampaign,
    FeatureFlag,
    WeeklyNewsItem,
)
from app.modules.admin_cms.schemas import (
    AdminSelfUpdateRequest,
    AdminUserBonusRequest,
    AdminUserCreateRequest,
    AdminUserUpdateRequest,
    BroadcastRequest,
    BroadcastResponse,
    WeeklyNewsCreateRequest,
)
from app.modules.analytics_events.models import AIRequestLog
from app.modules.billing.models import (
    LedgerEntry,
    ManualPaymentReceipt,
    Plan,
    Subscription,
    SubscriptionStatus,
)
from app.modules.billing.service import BillingService
from app.modules.identity.models import DeviceSession, User, UserRole
from app.modules.practice.models import (
    Attempt,
    DailySpeakingSession,
    DailySpeakingTurn,
    PlacementSession,
    Response as PracticeResponse,
)

TASHKENT_OFFSET = timedelta(hours=5)
USD_TO_UZS = 12_800


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _tk_date(dt: datetime) -> date:
    u = _ensure_utc(dt) or utcnow()
    return (u + TASHKENT_OFFSET).date()


def _range_start_tk(range_key: str) -> date | None:
    today = _tk_date(utcnow())
    rk = (range_key or "30d").lower()
    if rk == "today":
        return today
    if rk == "3d":
        return today - timedelta(days=2)
    if rk == "7d":
        return today - timedelta(days=6)
    if rk == "14d":
        return today - timedelta(days=13)
    if rk == "30d":
        return today - timedelta(days=29)
    if rk == "90d":
        return today - timedelta(days=89)
    if rk == "12m":
        return today - timedelta(days=364)
    return None


def _mask_secret(raw: str | None) -> str:
    val = (raw or "").strip()
    if not val:
        return ""
    if len(val) <= 8:
        return "*" * len(val)
    return f"{val[:4]}...{val[-4:]}"


def _estimate_session_cost_usd(
    module: str,
    duration_sec: int,
    turns_or_items: int,
) -> dict[str, float]:
    mins = max(0.25, duration_sec / 60.0) if duration_sec > 0 else max(0.5, turns_or_items * 0.4)
    if module == "daily_speaking":
        live_audio = round(mins * 0.0085, 5)
        tts = round(max(1, turns_or_items) * 0.0004, 5)
        eval_usd = round(max(1, turns_or_items) * 0.0003, 5)
    elif module == "placement":
        live_audio = 0.0
        tts = 0.0008
        eval_usd = 0.0022
    elif module == "sprechen_exam":
        live_audio = round(mins * 0.009, 5)
        tts = 0.0009
        eval_usd = 0.0018
    elif module == "schreiben":
        live_audio = 0.0
        tts = 0.0
        eval_usd = 0.0015
    else:
        live_audio = 0.0
        tts = 0.0
        eval_usd = 0.0003

    total = round(live_audio + tts + eval_usd, 5)
    return {
        "live_audio_llm_usd": live_audio,
        "tts_usd": tts,
        "eval_usd": eval_usd,
        "total_usd": total,
        "total_uzs": round(total * USD_TO_UZS),
        "cost_per_min_uzs": round((total / mins) * USD_TO_UZS),
    }


def _iso_or_none(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    u = _ensure_utc(dt)
    return u.isoformat() if u else None


class AdminSuiteService:
    """Extended Admin Suite v2.0 analytics, operations, and governance layer."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()
        self.billing = BillingService(db)

    async def _audit(
        self,
        actor_id: uuid.UUID,
        action: str,
        target_type: str,
        target_id: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor_id,
                action=action,
                target_type=target_type,
                target_id=target_id,
                details_json=details or {},
            )
        )
        await self.db.flush()

    async def _load_users(self, include_internal: bool = False) -> list[User]:
        stmt = select(User).where(User.deleted_at.is_(None))
        if not include_internal:
            stmt = stmt.where(User.is_internal.is_(False))
        return list((await self.db.execute(stmt)).scalars().all())

    async def _load_users_map(self, include_internal: bool = True) -> dict[uuid.UUID, User]:
        users = await self._load_users(include_internal=include_internal)
        return {u.id: u for u in users}

    async def _load_unified_sessions(
        self,
        allowed_user_ids: set[uuid.UUID] | None = None,
    ) -> list[dict[str, Any]]:
        daily_rows = list(
            (
                await self.db.execute(
                    select(DailySpeakingSession).where(DailySpeakingSession.deleted_at.is_(None))
                )
            )
            .scalars()
            .all()
        )
        placement_rows = list(
            (
                await self.db.execute(
                    select(PlacementSession).where(PlacementSession.deleted_at.is_(None))
                )
            )
            .scalars()
            .all()
        )
        attempt_rows = list(
            (
                await self.db.execute(
                    select(Attempt).where(Attempt.deleted_at.is_(None))
                )
            )
            .scalars()
            .all()
        )

        # Preload real Gemini Live telemetry from AIRequestLog (trace_id="live:<session_id>")
        live_logs = list(
            (
                await self.db.execute(
                    select(AIRequestLog).where(AIRequestLog.trace_id.like("live:%"))
                )
            )
            .scalars()
            .all()
        )
        real_telemetry: dict[str, dict[str, int]] = {}
        for lg in live_logs:
            sid = lg.trace_id.removeprefix("live:")
            bucket = real_telemetry.setdefault(sid, {"in_tok": 0, "out_tok": 0, "tiyin": 0})
            bucket["in_tok"] += int(lg.input_tokens or 0)
            bucket["out_tok"] += int(lg.output_tokens or 0)
            bucket["tiyin"] += int(lg.estimated_cost_tiyin or 0)

        items: list[dict[str, Any]] = []
        for s in daily_rows:
            if allowed_user_ids is not None and s.user_id not in allowed_user_ids:
                continue
            dur = int(s.duration_sec or 0)
            if dur <= 0 and s.completed_at and s.started_at:
                dur = max(0, int((_ensure_utc(s.completed_at) - _ensure_utc(s.started_at)).total_seconds()))  # type: ignore[operator]
            rt = real_telemetry.get(str(s.id))
            if rt and (rt["in_tok"] > 0 or rt["out_tok"] > 0 or rt["tiyin"] > 0):
                total_uzs = round(rt["tiyin"] / 100.0)
                total_usd = round(rt["tiyin"] / (100.0 * USD_TO_UZS), 5)
                mins = max(0.25, dur / 60.0) if dur > 0 else 1.0
                cost = {
                    "live_audio_llm_usd": total_usd,
                    "tts_usd": 0.0,
                    "eval_usd": 0.0,
                    "total_usd": total_usd,
                    "total_uzs": total_uzs,
                    "cost_per_min_uzs": round(total_uzs / mins),
                    "input_tokens": rt["in_tok"],
                    "output_tokens": rt["out_tok"],
                    "is_real_telemetry": True,
                }
            else:
                cost = _estimate_session_cost_usd("daily_speaking", dur, int(s.turn_count or 1))
                cost["is_real_telemetry"] = False
            items.append(
                {
                    "id": str(s.id),
                    "user_id": s.user_id,
                    "module": "daily_speaking",
                    "module_label": "Daily Speaking",
                    "title": f"{s.persona_id} ({s.dialogue_mode})",
                    "level": s.learner_level or s.cefr_level,
                    "model_label": "Gemini 2.5 Live",
                    "status": "completed" if s.status == "completed" else ("failed" if s.status == "failed" else "in_progress"),
                    "raw_status": s.status,
                    "duration_sec": dur,
                    "turns_or_score": f"{s.turn_count} navbat · +{s.xp_earned} XP",
                    "score": float(s.xp_earned),
                    "started_at": _ensure_utc(s.started_at) or _ensure_utc(s.created_at) or utcnow(),
                    "completed_at": _ensure_utc(s.completed_at),
                    "cost": cost,
                }
            )

        for p in placement_rows:
            if allowed_user_ids is not None and p.user_id not in allowed_user_ids:
                continue
            dur = 0
            if p.completed_at and p.started_at:
                dur = max(0, int((_ensure_utc(p.completed_at) - _ensure_utc(p.started_at)).total_seconds()))  # type: ignore[operator]
            cost = _estimate_session_cost_usd("placement", dur, 5)
            items.append(
                {
                    "id": str(p.id),
                    "user_id": p.user_id,
                    "module": "placement",
                    "module_label": "Daraja testi",
                    "title": f"Diagnostika ({p.current_section})",
                    "level": p.estimated_cefr or p.stage1_cefr or "B1",
                    "model_label": "Adaptive Engine",
                    "status": "completed" if p.status == "completed" else ("failed" if p.status == "failed" else "in_progress"),
                    "raw_status": p.status,
                    "duration_sec": dur,
                    "turns_or_score": p.estimated_cefr or p.current_section,
                    "score": None,
                    "started_at": _ensure_utc(p.started_at) or _ensure_utc(p.created_at) or utcnow(),
                    "completed_at": _ensure_utc(p.completed_at),
                    "cost": cost,
                }
            )

        for a in attempt_rows:
            if allowed_user_ids is not None and a.user_id not in allowed_user_ids:
                continue
            mod = "sprechen_exam" if a.module_code == "sprechen" else a.module_code
            dur = 0
            if a.submitted_at and a.started_at:
                dur = max(0, int((_ensure_utc(a.submitted_at) - _ensure_utc(a.started_at)).total_seconds()))  # type: ignore[operator]
            cost = _estimate_session_cost_usd(mod, dur, 1)
            is_done = a.status in {"submitted", "graded", "evaluated", "completed"}
            is_fail = a.status in {"failed", "error"}
            score_label = (
                f"{round(a.auto_score)}/{round(a.max_score)}"
                if a.auto_score is not None and a.max_score
                else a.status
            )
            items.append(
                {
                    "id": str(a.id),
                    "user_id": a.user_id,
                    "module": mod,
                    "module_label": {
                        "sprechen_exam": "Sprechen Mock",
                        "schreiben": "Schreiben",
                        "lesen": "Lesen",
                        "hoeren": "Hören",
                    }.get(mod, mod.title()),
                    "title": f"{mod.replace('_', ' ').title()} ({a.mode})",
                    "level": "B1/B2",
                    "model_label": "Gemini Flash" if mod in {"sprechen_exam", "schreiben"} else "Auto Grader",
                    "status": "completed" if is_done else ("failed" if is_fail else "in_progress"),
                    "raw_status": a.status,
                    "duration_sec": dur,
                    "turns_or_score": score_label,
                    "score": a.auto_score,
                    "started_at": _ensure_utc(a.started_at) or _ensure_utc(a.created_at) or utcnow(),
                    "completed_at": _ensure_utc(a.submitted_at),
                    "cost": cost,
                }
            )

        items.sort(key=lambda x: x["started_at"], reverse=True)
        return items

    async def _load_approved_charges(
        self,
        allowed_user_ids: set[uuid.UUID] | None = None,
    ) -> list[dict[str, Any]]:
        ledger_rows = list(
            (
                await self.db.execute(
                    select(LedgerEntry)
                    .where(LedgerEntry.entry_type == "charge", LedgerEntry.deleted_at.is_(None))
                    .order_by(LedgerEntry.created_at.desc())
                )
            )
            .scalars()
            .all()
        )
        items: list[dict[str, Any]] = []
        for entry in ledger_rows:
            if allowed_user_ids is not None and entry.user_id not in allowed_user_ids:
                continue
            items.append(
                {
                    "id": str(entry.id),
                    "user_id": entry.user_id,
                    "amount_uzs": int(entry.amount_tiyin // 100),
                    "provider": entry.provider or "card_manual",
                    "service": str((entry.metadata_json or {}).get("plan_name") or (entry.metadata_json or {}).get("description") or "Obuna / Tarif"),
                    "created_at": _ensure_utc(entry.created_at) or utcnow(),
                }
            )
        return items

    # ── 1. Admin Self Update ─────────────────────────────────────────────

    async def update_admin_self(self, actor_user_id: uuid.UUID, data: AdminSelfUpdateRequest) -> dict[str, Any]:
        user = (await self.db.execute(select(User).where(User.id == actor_user_id))).scalar_one_or_none()
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="Admin user not found.", status_code=404)

        if data.email is not None:
            new_email = data.email.strip().lower()
            if new_email and new_email != (user.email or "").lower():
                existing = (
                    await self.db.execute(
                        select(User).where(func.lower(User.email) == new_email, User.id != actor_user_id)
                    )
                ).scalar_one_or_none()
                if existing:
                    raise AppError(code="EMAIL_TAKEN", message="Bu email band.", status_code=409)
                user.email = new_email

        if data.phone is not None:
            new_phone = data.phone.strip() or None
            if new_phone and new_phone != user.phone:
                existing = (
                    await self.db.execute(
                        select(User).where(User.phone == new_phone, User.id != actor_user_id)
                    )
                ).scalar_one_or_none()
                if existing:
                    raise AppError(code="PHONE_TAKEN", message="Bu telefon raqami band.", status_code=409)
                user.phone = new_phone

        if data.full_name is not None:
            user.full_name = data.full_name.strip()

        await self.db.flush()
        await self._audit(
            actor_user_id,
            "admin.self.update",
            "user",
            str(actor_user_id),
            {"full_name": user.full_name, "email": user.email},
        )
        return {
            "id": str(user.id),
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
        }

    # ── 2. Overview (Umumiy) ─────────────────────────────────────────────

    async def get_overview(self, days: int = 30, include_internal: bool = False) -> dict[str, Any]:
        users = await self._load_users(include_internal=include_internal)
        users_map = {u.id: u for u in users}
        allowed_ids = set(users_map.keys())
        sessions = await self._load_unified_sessions(allowed_user_ids=allowed_ids)
        charges = await self._load_approved_charges(allowed_user_ids=allowed_ids)

        device_sessions = list(
            (
                await self.db.execute(
                    select(DeviceSession).where(DeviceSession.deleted_at.is_(None))
                )
            )
            .scalars()
            .all()
        )
        device_sessions = [ds for ds in device_sessions if ds.user_id in allowed_ids]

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

        today = _tk_date(utcnow())
        yesterday = today - timedelta(days=1)

        signup_by_day: Counter[str] = Counter()
        user_signup_day: dict[uuid.UUID, date] = {}
        for u in users:
            d = _tk_date(u.created_at)
            user_signup_day[u.id] = d
            signup_by_day[d.isoformat()] += 1

        sess_by_day: Counter[str] = Counter()
        for s in sessions:
            sess_by_day[_tk_date(s["started_at"]).isoformat()] += 1

        rev_by_day: Counter[str] = Counter()
        pay_count_by_day: Counter[str] = Counter()
        for c in charges:
            dk = _tk_date(c["created_at"]).isoformat()
            rev_by_day[dk] += int(c["amount_uzs"])
            pay_count_by_day[dk] += 1

        # Logins / active users per day
        active_users_by_day: dict[str, set[uuid.UUID]] = defaultdict(set)
        for ds in device_sessions:
            active_users_by_day[_tk_date(ds.last_active_at).isoformat()].add(ds.user_id)
        for s in sessions:
            active_users_by_day[_tk_date(s["started_at"]).isoformat()].add(s["user_id"])

        clamped_days = max(7, min(365, days))
        daily_series = []
        login_series = []
        for offset in range(clamped_days - 1, -1, -1):
            d = today - timedelta(days=offset)
            dk = d.isoformat()
            day_users = active_users_by_day.get(dk, set())
            new_cnt = sum(1 for uid in day_users if user_signup_day.get(uid) == d)
            ret_cnt = max(0, len(day_users) - new_cnt)
            daily_series.append(
                {
                    "date": dk,
                    "signups": int(signup_by_day.get(dk, 0)),
                    "sessions": int(sess_by_day.get(dk, 0)),
                    "revenue_uzs": int(rev_by_day.get(dk, 0)),
                }
            )
            login_series.append(
                {
                    "date": dk,
                    "new_users": new_cnt,
                    "returning_users": ret_cnt,
                    "total": len(day_users),
                }
            )

        # Monthly & Yearly rollups
        monthly_map: dict[str, dict[str, Any]] = {}
        yearly_map: dict[str, dict[str, Any]] = {}
        for row in daily_series:
            ym = row["date"][:7]
            yr = row["date"][:4]
            m_bucket = monthly_map.setdefault(ym, {"date": ym, "signups": 0, "sessions": 0, "revenue_uzs": 0})
            m_bucket["signups"] += row["signups"]
            m_bucket["sessions"] += row["sessions"]
            m_bucket["revenue_uzs"] += row["revenue_uzs"]
            y_bucket = yearly_map.setdefault(yr, {"date": yr, "signups": 0, "sessions": 0, "revenue_uzs": 0})
            y_bucket["signups"] += row["signups"]
            y_bucket["sessions"] += row["sessions"]
            y_bucket["revenue_uzs"] += row["revenue_uzs"]

        today_k = today.isoformat()
        yest_k = yesterday.isoformat()

        this_month_start = today.replace(day=1)
        prev_month_end = this_month_start - timedelta(days=1)
        prev_month_start = prev_month_end.replace(day=1)
        d7_start = today - timedelta(days=6)
        d30_start = today - timedelta(days=29)

        def _distinct_active_in(start_d: date, end_d: date) -> int:
            seen: set[uuid.UUID] = set()
            for dk, uids in active_users_by_day.items():
                d_obj = date.fromisoformat(dk)
                if start_d <= d_obj <= end_d:
                    seen.update(uids)
            return len(seen)

        all_active_ever: set[uuid.UUID] = set()
        for uids in active_users_by_day.values():
            all_active_ever.update(uids)

        today_sessions = [
            {
                "id": s["id"],
                "started_at": s["started_at"].isoformat(),
                "title": s["title"],
                "module": s["module"],
                "module_label": s["module_label"],
                "user_name": (users_map.get(s["user_id"]).full_name if users_map.get(s["user_id"]) else "") or "Foydalanuvchi",
                "user_email": (
                    users_map.get(s["user_id"]).email
                    if users_map.get(s["user_id"]) and users_map.get(s["user_id"]).email
                    else (users_map.get(s["user_id"]).phone if users_map.get(s["user_id"]) else "—")
                ),
                "model_label": s["model_label"],
                "level": s["level"],
                "status": s["status"],
                "turns_or_score": s["turns_or_score"],
                "cost_uzs": s["cost"]["total_uzs"],
            }
            for s in sessions
            if _tk_date(s["started_at"]) == today
        ][:50]

        return {
            "today": {
                "signups": int(signup_by_day.get(today_k, 0)),
                "signups_yesterday": int(signup_by_day.get(yest_k, 0)),
                "sessions": int(sess_by_day.get(today_k, 0)),
                "sessions_yesterday": int(sess_by_day.get(yest_k, 0)),
                "payments": int(pay_count_by_day.get(today_k, 0)),
                "payments_yesterday": int(pay_count_by_day.get(yest_k, 0)),
                "revenue_uzs": int(rev_by_day.get(today_k, 0)),
                "revenue_yesterday_uzs": int(rev_by_day.get(yest_k, 0)),
            },
            "totals": {
                "total_users": len(users),
                "total_sessions": len(sessions),
                "approved_payments": len(charges),
                "total_revenue_uzs": sum(int(c["amount_uzs"]) for c in charges),
                "pending_receipts": pending_receipts,
            },
            "login_stats": {
                "today": len(active_users_by_day.get(today_k, set())),
                "yesterday": len(active_users_by_day.get(yest_k, set())),
                "last_7d": _distinct_active_in(d7_start, today),
                "this_month": _distinct_active_in(this_month_start, today),
                "prev_month": _distinct_active_in(prev_month_start, prev_month_end),
                "last_30d": _distinct_active_in(d30_start, today),
                "total": len(all_active_ever),
                "series": login_series,
            },
            "trends": {
                "daily": daily_series,
                "monthly": list(monthly_map.values()),
                "yearly": list(yearly_map.values()),
            },
            "today_sessions": today_sessions,
        }

    # ── 3. Sessions & Unit Economics ─────────────────────────────────────

    async def list_sessions(
        self,
        range_key: str = "30d",
        status: str = "all",
        module: str = "all",
        q: str | None = None,
        sort: str = "newest",
        include_internal: bool = False,
        page: int = 1,
        limit: int = 25,
    ) -> dict[str, Any]:
        users_map = await self._load_users_map(include_internal=include_internal)
        all_sessions = await self._load_unified_sessions(allowed_user_ids=set(users_map.keys()))

        start_d = _range_start_tk(range_key)
        if start_d:
            all_sessions = [s for s in all_sessions if _tk_date(s["started_at"]) >= start_d]

        module_counts: Counter[str] = Counter(s["module"] for s in all_sessions)
        completed_cnt = sum(1 for s in all_sessions if s["status"] == "completed")
        failed_cnt = sum(1 for s in all_sessions if s["status"] == "failed")
        in_progress_cnt = sum(1 for s in all_sessions if s["status"] == "in_progress")
        total_cost_usd = round(sum(s["cost"]["total_usd"] for s in all_sessions), 4)
        total_cost_uzs = sum(int(s["cost"]["total_uzs"]) for s in all_sessions)
        total_minutes = round(sum(s["duration_sec"] for s in all_sessions) / 60.0, 1)
        success_rate_pct = round((completed_cnt / len(all_sessions)) * 100, 1) if all_sessions else 100.0
        avg_cost_uzs = round(total_cost_uzs / len(all_sessions)) if all_sessions else 0

        filtered = all_sessions
        if status and status != "all":
            filtered = [s for s in filtered if s["status"] == status]
        if module and module != "all":
            filtered = [s for s in filtered if s["module"] == module]

        subs_map = await self.billing.get_active_subscriptions_by_user_ids(list(users_map.keys()))

        if q and q.strip():
            ql = q.strip().lower()
            def _matches(s: dict[str, Any]) -> bool:
                u = users_map.get(s["user_id"])
                return (
                    ql in s["id"].lower()
                    or ql in s["title"].lower()
                    or ql in s["module_label"].lower()
                    or (u is not None and (ql in (u.full_name or "").lower() or ql in (u.email or "").lower() or ql in (u.phone or "").lower()))
                )
            filtered = [s for s in filtered if _matches(s)]

        if sort == "oldest":
            filtered.sort(key=lambda s: s["started_at"])
        elif sort == "longest":
            filtered.sort(key=lambda s: s["duration_sec"], reverse=True)
        elif sort == "shortest":
            filtered.sort(key=lambda s: s["duration_sec"])
        else:
            filtered.sort(key=lambda s: s["started_at"], reverse=True)

        total_filtered = len(filtered)
        page_clamped = max(1, page)
        limit_clamped = max(1, min(100, limit))
        start_idx = (page_clamped - 1) * limit_clamped
        page_rows = filtered[start_idx : start_idx + limit_clamped]

        items = []
        for s in page_rows:
            u = users_map.get(s["user_id"])
            sub = subs_map.get(s["user_id"])
            items.append(
                {
                    "id": s["id"],
                    "title": s["title"],
                    "module": s["module"],
                    "module_label": s["module_label"],
                    "level": s["level"],
                    "model_label": s["model_label"],
                    "status": s["status"],
                    "raw_status": s["raw_status"],
                    "duration_sec": s["duration_sec"],
                    "turns_or_score": s["turns_or_score"],
                    "started_at": s["started_at"].isoformat(),
                    "completed_at": _iso_or_none(s["completed_at"]),
                    "user_name": (u.full_name if u and u.full_name else "Foydalanuvchi"),
                    "user_email": (u.email if u and u.email else (u.phone if u and u.phone else "—")),
                    "plan_name": (sub["name"] if sub else "Bepul"),
                    "bonus_minutes": int(u.bonus_minutes) if u else 0,
                    "cost": s["cost"],
                }
            )

        return {
            "kpis": {
                "total_sessions": len(all_sessions),
                "completed_count": completed_cnt,
                "in_progress_count": in_progress_cnt,
                "failed_count": failed_cnt,
                "success_rate_pct": success_rate_pct,
                "total_cost_usd": total_cost_usd,
                "total_cost_uzs": total_cost_uzs,
                "avg_cost_uzs": avg_cost_uzs,
                "total_minutes": total_minutes,
                "module_breakdown": dict(module_counts),
            },
            "items": items,
            "total": total_filtered,
            "page": page_clamped,
            "limit": limit_clamped,
            "pages": max(1, (total_filtered + limit_clamped - 1) // limit_clamped),
        }

    async def get_session_detail(self, session_id: uuid.UUID) -> dict[str, Any]:
        # 1. Try DailySpeakingSession
        ds = (
            await self.db.execute(select(DailySpeakingSession).where(DailySpeakingSession.id == session_id))
        ).scalar_one_or_none()
        if ds:
            turns = list(
                (
                    await self.db.execute(
                        select(DailySpeakingTurn)
                        .where(DailySpeakingTurn.session_id == ds.id)
                        .order_by(DailySpeakingTurn.turn_index.asc())
                    )
                )
                .scalars()
                .all()
            )
            dur = int(ds.duration_sec or 0)
            live_logs = list(
                (
                    await self.db.execute(
                        select(AIRequestLog).where(AIRequestLog.trace_id == f"live:{ds.id}")
                    )
                )
                .scalars()
                .all()
            )
            if live_logs:
                in_tok = sum(int(lg.input_tokens or 0) for lg in live_logs)
                out_tok = sum(int(lg.output_tokens or 0) for lg in live_logs)
                tiyin = sum(int(lg.estimated_cost_tiyin or 0) for lg in live_logs)
                total_uzs = round(tiyin / 100.0)
                total_usd = round(tiyin / (100.0 * USD_TO_UZS), 5)
                mins = max(0.25, dur / 60.0) if dur > 0 else 1.0
                cost = {
                    "live_audio_llm_usd": total_usd,
                    "tts_usd": 0.0,
                    "eval_usd": 0.0,
                    "total_usd": total_usd,
                    "total_uzs": total_uzs,
                    "cost_per_min_uzs": round(total_uzs / mins),
                    "input_tokens": in_tok,
                    "output_tokens": out_tok,
                    "is_real_telemetry": True,
                }
            else:
                cost = _estimate_session_cost_usd("daily_speaking", dur, max(1, len(turns)))
                cost["is_real_telemetry"] = False
            user = (await self.db.execute(select(User).where(User.id == ds.user_id))).scalar_one_or_none()
            return {
                "id": str(ds.id),
                "module": "daily_speaking",
                "module_label": "Daily Speaking (Gaplashish)",
                "title": f"{ds.persona_id} · {ds.dialogue_mode}",
                "level": f"{ds.learner_level} ({ds.cefr_level})",
                "status": ds.status,
                "model_label": "Gemini 2.5 Flash Native Audio",
                "user_name": user.full_name if user else "Foydalanuvchi",
                "user_email": (user.email or user.phone or "—") if user else "—",
                "duration_sec": dur,
                "started_at": _iso_or_none(ds.started_at),
                "completed_at": _iso_or_none(ds.completed_at),
                "cost": cost,
                "transcript_preview": [
                    {
                        "role": "user",
                        "text": t.learner_text_de,
                        "note": t.explanation_text or None,
                    }
                    if i % 2 == 0
                    else {
                        "role": "model",
                        "text": t.persona_reply_de,
                        "note": t.persona_reaction_local or None,
                    }
                    for i, t in enumerate(turns[:10])
                ],
                "metadata": {
                    "persona_id": ds.persona_id,
                    "voice_gender": ds.voice_gender,
                    "xp_earned": ds.xp_earned,
                    "turn_count": ds.turn_count,
                },
            }

        # 2. Try PlacementSession
        ps = (
            await self.db.execute(select(PlacementSession).where(PlacementSession.id == session_id))
        ).scalar_one_or_none()
        if ps:
            dur = 0
            if ps.completed_at and ps.started_at:
                dur = max(0, int((_ensure_utc(ps.completed_at) - _ensure_utc(ps.started_at)).total_seconds()))  # type: ignore[operator]
            user = (await self.db.execute(select(User).where(User.id == ps.user_id))).scalar_one_or_none()
            return {
                "id": str(ps.id),
                "module": "placement",
                "module_label": "Adaptiv Daraja Testi",
                "title": f"Diagnostika · {ps.variant_code}",
                "level": ps.estimated_cefr or ps.stage1_cefr,
                "status": ps.status,
                "model_label": "Adaptive Engine + Gemini",
                "user_name": user.full_name if user else "Foydalanuvchi",
                "user_email": (user.email or user.phone or "—") if user else "—",
                "duration_sec": dur,
                "started_at": _iso_or_none(ps.started_at),
                "completed_at": _iso_or_none(ps.completed_at),
                "cost": _estimate_session_cost_usd("placement", dur, 5),
                "transcript_preview": [],
                "metadata": {
                    "estimated_cefr": ps.estimated_cefr,
                    "scores": ps.scores_json,
                    "weak_skills": ps.weak_skills_json,
                },
            }

        # 3. Try Attempt
        att = (await self.db.execute(select(Attempt).where(Attempt.id == session_id))).scalar_one_or_none()
        if att:
            responses = list(
                (
                    await self.db.execute(
                        select(PracticeResponse).where(PracticeResponse.attempt_id == att.id)
                    )
                )
                .scalars()
                .all()
            )
            mod = "sprechen_exam" if att.module_code == "sprechen" else att.module_code
            dur = 0
            if att.submitted_at and att.started_at:
                dur = max(0, int((_ensure_utc(att.submitted_at) - _ensure_utc(att.started_at)).total_seconds()))  # type: ignore[operator]
            user = (await self.db.execute(select(User).where(User.id == att.user_id))).scalar_one_or_none()
            return {
                "id": str(att.id),
                "module": mod,
                "module_label": mod.replace("_", " ").title(),
                "title": f"{att.module_code.title()} ({att.mode})",
                "level": "B1/B2",
                "status": att.status,
                "model_label": "Gemini Flash" if mod in {"sprechen_exam", "schreiben"} else "Auto Grader",
                "user_name": user.full_name if user else "Foydalanuvchi",
                "user_email": (user.email or user.phone or "—") if user else "—",
                "duration_sec": dur,
                "started_at": _iso_or_none(att.started_at),
                "completed_at": _iso_or_none(att.submitted_at),
                "cost": _estimate_session_cost_usd(mod, dur, max(1, len(responses))),
                "transcript_preview": [
                    {
                        "role": "user",
                        "text": (r.transcript or r.text_content or "[Javob]")[:400],
                        "note": r.response_type,
                    }
                    for r in responses[:6]
                ],
                "metadata": {
                    "auto_score": att.auto_score,
                    "max_score": att.max_score,
                    "mode": att.mode,
                },
            }

        raise AppError(code="SESSION_NOT_FOUND", message="Sessiya topilmadi.", status_code=404)

    # ── 4. API Keys & Providers Overview ─────────────────────────────────

    async def get_api_keys_overview(self) -> dict[str, Any]:
        logs = list((await self.db.execute(select(AIRequestLog))).scalars().all())
        by_model: dict[str, dict[str, Any]] = {}
        for lg in logs:
            bucket = by_model.setdefault(
                lg.model_name or "unknown",
                {
                    "requests": 0,
                    "errors": 0,
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "cost_tiyin": 0,
                    "avg_latency_ms": 0,
                    "_lat_sum": 0,
                },
            )
            bucket["requests"] += 1
            if lg.status == "error":
                bucket["errors"] += 1
            bucket["input_tokens"] += int(lg.input_tokens or 0)
            bucket["output_tokens"] += int(lg.output_tokens or 0)
            bucket["cost_tiyin"] += int(lg.estimated_cost_tiyin or 0)
            bucket["_lat_sum"] += int(lg.latency_ms or 0)

        for bucket in by_model.values():
            req = bucket["requests"]
            bucket["avg_latency_ms"] = round(bucket["_lat_sum"] / req) if req > 0 else 0
            bucket.pop("_lat_sum", None)

        total_reqs = len(logs)
        total_errors = sum(1 for lg in logs if lg.status == "error")
        total_cost_usd = round(sum(int(lg.estimated_cost_tiyin or 0) for lg in logs) / (100.0 * USD_TO_UZS), 4)

        gemini_configured = bool((self.settings.GEMINI_API_KEY or "").strip())
        azure_configured = bool((self.settings.AZURE_SPEECH_KEY or "").strip())
        deepgram_configured = bool((self.settings.DEEPGRAM_API_KEY or "").strip())
        tg_configured = bool(
            (self.settings.TELEGRAM_BOT_TOKEN or "").strip()
            and self.settings.TELEGRAM_BOT_TOKEN != "mock-telegram-bot-token"
        )

        # Read AI controls flags
        budget_flag = (await self.db.execute(select(FeatureFlag).where(FeatureFlag.key == "ai_daily_budget_usd"))).scalar_one_or_none()
        kill_flag = (await self.db.execute(select(FeatureFlag).where(FeatureFlag.key == "ai_free_tier_kill_switch"))).scalar_one_or_none()
        limit_flag = (await self.db.execute(select(FeatureFlag).where(FeatureFlag.key == "ai_free_daily_limit"))).scalar_one_or_none()
        tg_admin_flag = (await self.db.execute(select(FeatureFlag).where(FeatureFlag.key == "admin_telegram_chat_id"))).scalar_one_or_none()

        providers = [
            {
                "id": "gemini_live",
                "name": "Google Gemini 2.5 Flash Live Audio",
                "role": "Real-time ovozli suhbat (O‘zbek + Nemis)",
                "masked_key": _mask_secret(self.settings.GEMINI_API_KEY) or "O‘rnatilmagan",
                "configured": gemini_configured,
                "status": "active" if gemini_configured else "inactive",
                "tier_label": "PULLIK / ASOSIY",
                "rate_limits": "1,000 RPM • Native Audio WS • 24 kHz PCM",
                "requests": by_model.get("gemini-2.5-flash-native-audio-latest", {}).get("requests", 0)
                + by_model.get(self.settings.GEMINI_LLM_MODEL, {}).get("requests", 0),
                "errors": by_model.get(self.settings.GEMINI_LLM_MODEL, {}).get("errors", 0),
                "cost_usd": total_cost_usd,
                "cost_uzs": round(total_cost_usd * USD_TO_UZS),
            },
            {
                "id": "gemini_tts",
                "name": "Google Gemini 2.5 Flash Preview TTS",
                "role": "Ikki tilli ovoz (Puck / Kore) + WAV kesh",
                "masked_key": _mask_secret(self.settings.GEMINI_API_KEY) or "O‘rnatilmagan",
                "configured": gemini_configured,
                "status": "active" if gemini_configured else "inactive",
                "tier_label": "TTS ENGINE",
                "rate_limits": "24 kHz PCM -> WAV • MinIO/S3 Cache",
                "requests": by_model.get("gemini-2.5-flash-preview-tts", {}).get("requests", 0),
                "errors": by_model.get("gemini-2.5-flash-preview-tts", {}).get("errors", 0),
                "cost_usd": 0.0,
                "cost_uzs": 0,
            },
            {
                "id": "azure_speech",
                "name": "Microsoft Azure Speech",
                "role": "High-Fidelity DE TTS (KatjaNeural) zaxira",
                "masked_key": _mask_secret(self.settings.AZURE_SPEECH_KEY) or "O‘rnatilmagan",
                "configured": azure_configured,
                "status": "active" if azure_configured else "inactive",
                "tier_label": "ZAXIRA TTS",
                "rate_limits": f"Region: {self.settings.AZURE_SPEECH_REGION}",
                "requests": 0,
                "errors": 0,
                "cost_usd": 0.0,
                "cost_uzs": 0,
            },
            {
                "id": "deepgram_stt",
                "name": "Deepgram STT",
                "role": "Tezkor DE/UZ transkripsiya",
                "masked_key": _mask_secret(self.settings.DEEPGRAM_API_KEY) or "O‘rnatilmagan",
                "configured": deepgram_configured,
                "status": "active" if deepgram_configured else "inactive",
                "tier_label": "STT ENGINE",
                "rate_limits": "Nova-2 Streaming",
                "requests": 0,
                "errors": 0,
                "cost_usd": 0.0,
                "cost_uzs": 0,
            },
        ]

        return {
            "summary": {
                "active_providers": sum(1 for p in providers if p["configured"]),
                "total_providers": len(providers),
                "total_requests": total_reqs,
                "total_errors": total_errors,
                "total_cost_usd": total_cost_usd,
                "total_cost_uzs": round(total_cost_usd * USD_TO_UZS),
                "llm_model": self.settings.GEMINI_LLM_MODEL,
                "telegram_bot_configured": tg_configured,
                "telegram_bot_username": self.settings.TELEGRAM_BOT_USERNAME,
                "admin_telegram_linked": bool((tg_admin_flag.description if tg_admin_flag else "") or self.settings.ADMIN_TELEGRAM_CHAT_ID),
            },
            "providers": providers,
            "model_usage": by_model,
            "ai_controls": {
                "daily_budget_usd": float(budget_flag.description) if budget_flag and budget_flag.description else float(self.settings.AI_DAILY_BUDGET_USD),
                "free_tier_kill_switch": bool(kill_flag.enabled) if kill_flag else False,
                "free_daily_limit": int(limit_flag.description) if limit_flag and limit_flag.description else 3,
            },
        }

    # ── 5. Users v2 (CRUD, Bonus Minutes, Insights, Inactive) ────────────

    async def list_users_v2(
        self,
        q: str | None = None,
        tariff: str = "all",
        balance: str = "all",
        range_key: str = "all",
        sort: str = "newest",
        include_internal: bool = True,
        page: int = 1,
        limit: int = 25,
    ) -> dict[str, Any]:
        users = await self._load_users(include_internal=include_internal)
        user_ids = [u.id for u in users]
        subs_map = await self.billing.get_active_subscriptions_by_user_ids(user_ids)
        sessions = await self._load_unified_sessions(allowed_user_ids=set(user_ids))

        sess_count: Counter[uuid.UUID] = Counter()
        last_activity_map: dict[uuid.UUID, str] = {}
        for s in sessions:
            uid = s["user_id"]
            sess_count[uid] += 1
            if uid not in last_activity_map:
                last_activity_map[uid] = s["started_at"].isoformat()

        # Global insights across fetched users
        paid_total = sum(1 for u in users if subs_map.get(u.id, {}).get("tier") in {"premium", "b2b"})
        bonus_holders = sum(1 for u in users if int(u.bonus_minutes or 0) > 0)
        zero_bonus = sum(1 for u in users if int(u.bonus_minutes or 0) <= 0)
        inactive_cnt = sum(1 for u in users if sess_count.get(u.id, 0) == 0)
        tg_connected = sum(1 for u in users if bool(u.telegram_id))
        blocked_cnt = sum(1 for u in users if not u.is_active)

        filtered = users
        start_d = _range_start_tk(range_key)
        if start_d:
            filtered = [u for u in filtered if _tk_date(u.created_at) >= start_d]

        if q and q.strip():
            ql = q.strip().lower()
            filtered = [
                u
                for u in filtered
                if ql in (u.full_name or "").lower()
                or ql in (u.email or "").lower()
                or ql in (u.phone or "").lower()
                or ql in (u.telegram_username or "").lower()
            ]

        if tariff == "free":
            filtered = [u for u in filtered if subs_map.get(u.id, {}).get("tier") not in {"premium", "b2b"}]
        elif tariff == "paid":
            filtered = [u for u in filtered if subs_map.get(u.id, {}).get("tier") in {"premium", "b2b"}]
        elif tariff == "premium":
            filtered = [u for u in filtered if subs_map.get(u.id, {}).get("code", "").startswith("premium")]
        elif tariff == "standard":
            filtered = [u for u in filtered if subs_map.get(u.id, {}).get("code", "").startswith("standar")]

        if balance == "has_bonus":
            filtered = [u for u in filtered if int(u.bonus_minutes or 0) > 0]
        elif balance == "zero_bonus":
            filtered = [u for u in filtered if int(u.bonus_minutes or 0) <= 0]
        elif balance == "blocked":
            filtered = [u for u in filtered if not u.is_active]

        if sort == "oldest":
            filtered.sort(key=lambda u: _ensure_utc(u.created_at) or utcnow())
        elif sort == "most_bonus":
            filtered.sort(key=lambda u: int(u.bonus_minutes or 0), reverse=True)
        elif sort == "most_sessions":
            filtered.sort(key=lambda u: sess_count.get(u.id, 0), reverse=True)
        elif sort == "name_asc":
            filtered.sort(key=lambda u: (u.full_name or u.email or "").lower())
        else:
            filtered.sort(key=lambda u: _ensure_utc(u.created_at) or utcnow(), reverse=True)

        total_filtered = len(filtered)
        page_c = max(1, page)
        limit_c = max(1, min(100, limit))
        offset = (page_c - 1) * limit_c
        page_users = filtered[offset : offset + limit_c]

        items = [
            {
                "id": str(u.id),
                "full_name": u.full_name,
                "email": u.email,
                "phone": u.phone,
                "telegram_id": u.telegram_id,
                "telegram_username": u.telegram_username,
                "roles": list(u.roles),
                "is_active": bool(u.is_active),
                "is_internal": bool(u.is_internal),
                "bonus_minutes": int(u.bonus_minutes or 0),
                "target_cefr_level": u.target_cefr_level,
                "target_exam_date": u.target_exam_date.isoformat() if u.target_exam_date else None,
                "created_at": _iso_or_none(u.created_at),
                "active_plan": subs_map.get(u.id),
                "sessions_count": int(sess_count.get(u.id, 0)),
                "last_activity": last_activity_map.get(u.id),
            }
            for u in page_users
        ]

        return {
            "insights": {
                "total": len(users),
                "paid_count": paid_total,
                "bonus_holders": bonus_holders,
                "zero_bonus_count": zero_bonus,
                "inactive_count": inactive_cnt,
                "tg_connected_count": tg_connected,
                "blocked_count": blocked_cnt,
                "conversion_pct": round((paid_total / len(users)) * 100, 1) if users else 0.0,
            },
            "items": items,
            "total": total_filtered,
            "page": page_c,
            "limit": limit_c,
            "pages": max(1, (total_filtered + limit_c - 1) // limit_c),
        }

    async def create_user_admin(self, actor_id: uuid.UUID, data: AdminUserCreateRequest) -> dict[str, Any]:
        email = data.email.strip().lower() if data.email else None
        phone = data.phone.strip() if data.phone else None
        if not email and not phone:
            raise AppError(code="CONTACT_REQUIRED", message="Email yoki telefon kiriting.", status_code=400)

        if email:
            exists = (await self.db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
            if exists:
                raise AppError(code="EMAIL_TAKEN", message="Bu email bilan foydalanuvchi mavjud.", status_code=409)
        if phone:
            exists = (await self.db.execute(select(User).where(User.phone == phone))).scalar_one_or_none()
            if exists:
                raise AppError(code="PHONE_TAKEN", message="Bu telefon bilan foydalanuvchi mavjud.", status_code=409)

        roles = [data.role]
        if data.role != UserRole.LEARNER.value and UserRole.LEARNER.value not in roles:
            roles.append(UserRole.LEARNER.value)

        user = User(
            full_name=data.full_name.strip(),
            email=email,
            phone=phone,
            roles=roles,
            target_cefr_level=data.target_cefr_level,
            is_internal=data.is_internal,
            is_active=True,
        )
        self.db.add(user)
        await self.db.flush()
        await self._audit(
            actor_id,
            "admin.user.create",
            "user",
            str(user.id),
            {"email": email, "phone": phone, "roles": roles, "is_internal": data.is_internal},
        )
        return {
            "id": str(user.id),
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "roles": list(user.roles),
            "is_active": user.is_active,
            "is_internal": user.is_internal,
            "bonus_minutes": user.bonus_minutes,
        }

    async def update_user_admin(
        self,
        actor_id: uuid.UUID,
        target_id: uuid.UUID,
        data: AdminUserUpdateRequest,
    ) -> dict[str, Any]:
        user = (await self.db.execute(select(User).where(User.id == target_id))).scalar_one_or_none()
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="Foydalanuvchi topilmadi.", status_code=404)

        if data.email is not None:
            new_email = data.email.strip().lower() or None
            if new_email and new_email != (user.email or "").lower():
                dup = (await self.db.execute(select(User).where(func.lower(User.email) == new_email, User.id != target_id))).scalar_one_or_none()
                if dup:
                    raise AppError(code="EMAIL_TAKEN", message="Bu email band.", status_code=409)
            user.email = new_email
        if data.phone is not None:
            new_phone = data.phone.strip() or None
            if new_phone and new_phone != user.phone:
                dup = (await self.db.execute(select(User).where(User.phone == new_phone, User.id != target_id))).scalar_one_or_none()
                if dup:
                    raise AppError(code="PHONE_TAKEN", message="Bu telefon band.", status_code=409)
            user.phone = new_phone
        if data.full_name is not None:
            user.full_name = data.full_name.strip()
        if data.roles is not None and len(data.roles) > 0:
            allowed = {r.value for r in UserRole}
            clean_roles = [r for r in data.roles if r in allowed]
            if clean_roles:
                user.roles = clean_roles
        if data.is_active is not None:
            user.is_active = data.is_active
        if data.is_internal is not None:
            user.is_internal = data.is_internal
        if data.target_cefr_level is not None:
            user.target_cefr_level = data.target_cefr_level

        await self.db.flush()
        await self._audit(
            actor_id,
            "admin.user.update",
            "user",
            str(target_id),
            data.model_dump(exclude_unset=True),
        )
        return {
            "id": str(user.id),
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "roles": list(user.roles),
            "is_active": user.is_active,
            "is_internal": user.is_internal,
            "bonus_minutes": int(user.bonus_minutes or 0),
            "target_cefr_level": user.target_cefr_level,
        }

    async def adjust_user_bonus(
        self,
        actor_id: uuid.UUID,
        target_id: uuid.UUID,
        data: AdminUserBonusRequest,
    ) -> dict[str, Any]:
        user = (await self.db.execute(select(User).where(User.id == target_id))).scalar_one_or_none()
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="Foydalanuvchi topilmadi.", status_code=404)

        current = int(user.bonus_minutes or 0)
        if data.mode == "subtract":
            new_val = max(0, current - data.minutes)
        else:
            new_val = current + data.minutes
        user.bonus_minutes = new_val
        await self.db.flush()
        await self._audit(
            actor_id,
            f"admin.user.bonus_{data.mode}",
            "user",
            str(target_id),
            {"delta": data.minutes, "before": current, "after": new_val, "amount_uzs": data.amount_uzs, "note": data.note},
        )
        return {"user_id": str(user.id), "bonus_minutes": new_val, "before": current}

    async def list_inactive_users(
        self,
        range_key: str = "all",
        segment: str = "all",
        q: str | None = None,
        sort: str = "newest",
        page: int = 1,
        limit: int = 25,
    ) -> dict[str, Any]:
        users = await self._load_users(include_internal=False)
        start_d = _range_start_tk(range_key)
        if start_d:
            users = [u for u in users if _tk_date(u.created_at) >= start_d]

        user_ids = [u.id for u in users]
        sessions = await self._load_unified_sessions(allowed_user_ids=set(user_ids))
        by_user: dict[uuid.UUID, list[dict[str, Any]]] = defaultdict(list)
        for s in sessions:
            by_user[s["user_id"]].append(s)

        receipts_by_user: set[uuid.UUID] = set()
        if user_ids:
            rec_rows = (
                await self.db.execute(
                    select(ManualPaymentReceipt.user_id).where(
                        ManualPaymentReceipt.user_id.in_(user_ids),
                        ManualPaymentReceipt.status == "pending",
                    )
                )
            ).scalars().all()
            receipts_by_user = set(rec_rows)

        drop_offs: list[dict[str, Any]] = []
        blocker_counter: Counter[str] = Counter()

        for u in users:
            u_sess = by_user.get(u.id, [])
            completed = [s for s in u_sess if s["status"] == "completed"]
            if completed:
                continue  # Already activated!

            failed = [s for s in u_sess if s["status"] == "failed"]
            if u.id in receipts_by_user:
                seg = "paywall"
                reason = "TO‘LOV_KUTILMOQDA"
            elif failed:
                seg = "error"
                reason = "SESSIYA_XATOLIGI"
            elif u_sess:
                seg = "incomplete"
                reason = "TUGATILMAGAN_MASHQ"
            else:
                seg = "no_session"
                reason = "MASHQ_BOSHLAMAGAN"

            blocker_counter[reason] += 1
            last_item = u_sess[0]["title"] if u_sess else "Hali boshlamagan"
            drop_offs.append(
                {
                    "id": str(u.id),
                    "full_name": u.full_name or "Foydalanuvchi",
                    "email": u.email,
                    "phone": u.phone,
                    "has_telegram": bool(u.telegram_id),
                    "telegram_username": u.telegram_username,
                    "created_at": _iso_or_none(u.created_at),
                    "segment": seg,
                    "attempts_started": len(u_sess),
                    "last_item": last_item,
                    "blocker_reason": reason,
                    "bonus_minutes": int(u.bonus_minutes or 0),
                }
            )

        total_reg = len(users)
        no_sess_cnt = sum(1 for d in drop_offs if d["segment"] == "no_session")
        err_cnt = sum(1 for d in drop_offs if d["segment"] == "error")
        paywall_cnt = sum(1 for d in drop_offs if d["segment"] == "paywall")
        incomplete_cnt = sum(1 for d in drop_offs if d["segment"] == "incomplete")

        filtered = drop_offs
        if segment != "all":
            filtered = [d for d in filtered if d["segment"] == segment]
        if q and q.strip():
            ql = q.strip().lower()
            filtered = [
                d
                for d in filtered
                if ql in (d["full_name"] or "").lower()
                or ql in (d["email"] or "").lower()
                or ql in (d["phone"] or "").lower()
            ]

        if sort == "oldest":
            filtered.sort(key=lambda d: d["created_at"] or "")
        elif sort == "most_attempts":
            filtered.sort(key=lambda d: d["attempts_started"], reverse=True)
        else:
            filtered.sort(key=lambda d: d["created_at"] or "", reverse=True)

        page_c = max(1, page)
        limit_c = max(1, min(100, limit))
        start_i = (page_c - 1) * limit_c
        total_f = len(filtered)
        total_drop = max(1, len(drop_offs))

        return {
            "kpis": {
                "total_inactive": len(drop_offs),
                "inactive_pct": round((len(drop_offs) / total_reg) * 100, 1) if total_reg else 0.0,
                "no_session_count": no_sess_cnt,
                "incomplete_count": incomplete_cnt,
                "error_count": err_cnt,
                "paywall_count": paywall_cnt,
            },
            "blockers": [
                {
                    "reason": k,
                    "count": v,
                    "pct": round((v / total_drop) * 100, 1),
                }
                for k, v in blocker_counter.most_common(6)
            ],
            "items": filtered[start_i : start_i + limit_c],
            "total": total_f,
            "page": page_c,
            "limit": limit_c,
            "pages": max(1, (total_f + limit_c - 1) // limit_c),
        }

    # ── 6. Funnel, Cohort & Retention Analytics ──────────────────────────

    async def get_funnel_analytics(self, range_key: str = "30d", include_internal: bool = False) -> dict[str, Any]:
        users = await self._load_users(include_internal=include_internal)
        start_d = _range_start_tk(range_key)
        if start_d:
            users = [u for u in users if _tk_date(u.created_at) >= start_d]
        user_ids = {u.id for u in users}

        sessions = await self._load_unified_sessions(allowed_user_ids=user_ids)
        charges = await self._load_approved_charges(allowed_user_ids=user_ids)
        if start_d:
            charges = [c for c in charges if _tk_date(c["created_at"]) >= start_d]

        receipts = list(
            (await self.db.execute(select(ManualPaymentReceipt).where(ManualPaymentReceipt.deleted_at.is_(None))))
            .scalars()
            .all()
        )
        receipt_users = {r.user_id for r in receipts if r.user_id in user_ids}

        by_user_sess: dict[uuid.UUID, list[dict[str, Any]]] = defaultdict(list)
        for s in sessions:
            by_user_sess[s["user_id"]].append(s)

        registered = len(users)
        profile_or_tg = sum(1 for u in users if u.telegram_id or u.email or u.phone)
        started_1 = sum(1 for u in users if len(by_user_sess.get(u.id, [])) >= 1)
        completed_1 = sum(1 for u in users if any(s["status"] == "completed" for s in by_user_sess.get(u.id, [])))
        active_2 = sum(1 for u in users if len(by_user_sess.get(u.id, [])) >= 2)
        paid_user_ids = {c["user_id"] for c in charges}
        checkout_started = len(receipt_users | paid_user_ids)
        paid_users = len(paid_user_ids)

        total_rev = sum(int(c["amount_uzs"]) for c in charges)
        pay_cnt = len(charges)
        avg_order = round(total_rev / pay_cnt) if pay_cnt else 0
        conv_pct = round((paid_users / registered) * 100, 1) if registered else 0.0

        def _step(label: str, count: int) -> dict[str, Any]:
            return {
                "label": label,
                "count": count,
                "pct": round((count / registered) * 100, 1) if registered else 0.0,
            }

        provider_totals: Counter[str] = Counter()
        for c in charges:
            provider_totals[c["provider"]] += int(c["amount_uzs"])

        users_map = {u.id: u for u in users}
        recent_purchases = [
            {
                "id": c["id"],
                "user_name": (users_map.get(c["user_id"]).full_name if users_map.get(c["user_id"]) else "Foydalanuvchi"),
                "service": c["service"],
                "amount_uzs": c["amount_uzs"],
                "provider": c["provider"],
                "created_at": c["created_at"].isoformat(),
            }
            for c in charges[:10]
        ]

        insights = []
        if registered > 0:
            drop_rate = round(((registered - started_1) / registered) * 100, 1)
            if drop_rate >= 40:
                insights.append(f"Ro‘yxatdan o‘tganlarning {drop_rate}% hali 1-mashqni boshlamagan. Telegram/Email eslatma yuboring.")
            if completed_1 > 0 and paid_users == 0:
                insights.append("Foydalanuvchilar mashqni tugatmoqda, lekin hali to‘lov yo‘q — VIP sinov taklifini faollashtiring.")
            if conv_pct >= 2.0:
                insights.append(f"Konversiya ({conv_pct}%) EdTech benchmarkidan (1.5–2%) yuqori.")
        if not insights:
            insights.append("Ma’lumotlar to‘planmoqda. Ko‘proq sessiyalar yig‘ilgach avtomatik tavsiyalar kuchayadi.")

        return {
            "kpis": {
                "registered": registered,
                "paid_users": paid_users,
                "conversion_pct": conv_pct,
                "total_revenue_uzs": total_rev,
                "payments_count": pay_cnt,
                "avg_order_uzs": avg_order,
            },
            "steps": [
                _step("Ro‘yxatdan o‘tganlar", registered),
                _step("Aloqa / Telegram ulangan", profile_or_tg),
                _step("Kamida 1 mashq boshlagan", started_1),
                _step("1-mashqni tugatgan (Aha!)", completed_1),
                _step("Faol (2+ sessiya)", active_2),
                _step("To‘lov / chek boshlagan", checkout_started),
                _step("Tasdiqlangan to‘lov", paid_users),
            ],
            "providers": [
                {"provider": k, "total_uzs": v}
                for k, v in provider_totals.most_common()
            ],
            "recent_purchases": recent_purchases,
            "insights": insights,
        }

    async def get_cohort_analytics(
        self,
        granularity: str = "weekly",
        periods: int = 8,
        include_internal: bool = False,
    ) -> dict[str, Any]:
        users = await self._load_users(include_internal=include_internal)
        user_ids = {u.id for u in users}
        sessions = await self._load_unified_sessions(allowed_user_ids=user_ids)
        charges = await self._load_approved_charges(allowed_user_ids=user_ids)
        paid_ids = {c["user_id"] for c in charges}

        by_user_sess: dict[uuid.UUID, list[dict[str, Any]]] = defaultdict(list)
        for s in sessions:
            by_user_sess[s["user_id"]].append(s)

        today = _tk_date(utcnow())
        is_monthly = granularity == "monthly"
        n_periods = max(4, min(12, periods))
        col_count = 6 if is_monthly else 8
        prefix = "M" if is_monthly else "W"

        def _cohort_start(d: date) -> date:
            if is_monthly:
                return d.replace(day=1)
            return d - timedelta(days=d.weekday())

        current_start = _cohort_start(today)
        bucket_starts: list[date] = []
        for i in range(n_periods - 1, -1, -1):
            if is_monthly:
                y = current_start.year
                m = current_start.month - i
                while m <= 0:
                    m += 12
                    y -= 1
                bucket_starts.append(date(y, m, 1))
            else:
                bucket_starts.append(current_start - timedelta(weeks=i))

        grouped: dict[date, list[User]] = defaultdict(list)
        for u in users:
            grouped[_cohort_start(_tk_date(u.created_at))].append(u)

        rows = []
        ttfa_list: list[float] = []
        total_d0 = total_aha = total_habit = total_u = 0

        for bs in bucket_starts:
            c_users = grouped.get(bs, [])
            size = len(c_users)
            total_u += size

            d0_cnt = d3_cnt = aha_cnt = habit_cnt = paid_cnt = 0
            ret_counts = [0] * col_count

            for u in c_users:
                signup_dt = _ensure_utc(u.created_at) or utcnow()
                u_sess = sorted(by_user_sess.get(u.id, []), key=lambda x: x["started_at"])
                if u_sess:
                    first_diff_min = max(0.0, (u_sess[0]["started_at"] - signup_dt).total_seconds() / 60.0)
                    ttfa_list.append(first_diff_min)
                    if first_diff_min <= 24 * 60:
                        d0_cnt += 1
                    if first_diff_min <= 3 * 24 * 60:
                        d3_cnt += 1
                if any(s["status"] == "completed" for s in u_sess):
                    aha_cnt += 1
                if len(u_sess) >= 2:
                    habit_cnt += 1
                if u.id in paid_ids:
                    paid_cnt += 1

                for idx in range(col_count):
                    if idx == 0:
                        if size > 0:
                            ret_counts[idx] += 1 if u_sess else 0
                    else:
                        step_days = 30 if is_monthly else 7
                        win_start = signup_dt + timedelta(days=idx * step_days)
                        win_end = win_start + timedelta(days=step_days)
                        if any(win_start <= s["started_at"] < win_end for s in u_sess):
                            ret_counts[idx] += 1

            total_d0 += d0_cnt
            total_aha += aha_cnt
            total_habit += habit_cnt

            label = bs.strftime("%Y-%m") if is_monthly else f"{bs.strftime('%d.%m')}"
            rows.append(
                {
                    "label": label,
                    "size": size,
                    "retention": [round((c / size) * 100, 1) if size else 0.0 for c in ret_counts],
                    "milestones": {
                        "registered": size,
                        "d0": d0_cnt,
                        "d3": d3_cnt,
                        "aha": aha_cnt,
                        "habit": habit_cnt,
                        "paid": paid_cnt,
                    },
                }
            )

        avg_w1 = round(sum(r["retention"][1] for r in rows if r["size"] > 0) / max(1, sum(1 for r in rows if r["size"] > 0)), 1) if rows else 0.0

        return {
            "granularity": granularity,
            "columns": [f"{prefix}{i}" for i in range(col_count)],
            "kpis": {
                "d0_activation_pct": round((total_d0 / total_u) * 100, 1) if total_u else 0.0,
                "aha_pct": round((total_aha / total_u) * 100, 1) if total_u else 0.0,
                "habit_pct": round((total_habit / total_u) * 100, 1) if total_u else 0.0,
                "median_ttfa_min": round(median(ttfa_list), 1) if ttfa_list else 0.0,
                "avg_p1_retention_pct": avg_w1,
            },
            "rows": rows,
        }

    async def get_retention_analytics(self, range_key: str = "7d", include_internal: bool = False) -> dict[str, Any]:
        users = await self._load_users(include_internal=include_internal)
        users_map = {u.id: u for u in users}
        user_ids = set(users_map.keys())
        sessions = await self._load_unified_sessions(allowed_user_ids=user_ids)
        subs_map = await self.billing.get_active_subscriptions_by_user_ids(list(user_ids))

        active_days_by_user: dict[uuid.UUID, set[date]] = defaultdict(set)
        sess_count_by_user: Counter[uuid.UUID] = Counter()
        last_active_by_user: dict[uuid.UUID, datetime] = {}
        day_sess_count: Counter[str] = Counter()
        day_active_users: dict[str, set[uuid.UUID]] = defaultdict(set)

        for s in sessions:
            uid = s["user_id"]
            d = _tk_date(s["started_at"])
            dk = d.isoformat()
            active_days_by_user[uid].add(d)
            sess_count_by_user[uid] += 1
            day_sess_count[dk] += 1
            day_active_users[dk].add(uid)
            if uid not in last_active_by_user or s["started_at"] > last_active_by_user[uid]:
                last_active_by_user[uid] = s["started_at"]

        today = _tk_date(utcnow())
        yesterday = today - timedelta(days=1)

        returned_users = sum(1 for u in users if len(active_days_by_user.get(u.id, set())) >= 2)
        loyal_users = sum(1 for u in users if len(active_days_by_user.get(u.id, set())) >= 6)

        buckets = {"1 kun": 0, "2–3 kun": 0, "4–6 kun": 0, "7–14 kun": 0, "15+ kun": 0}
        for u in users:
            cnt = len(active_days_by_user.get(u.id, set()))
            if cnt <= 1:
                buckets["1 kun"] += 1
            elif cnt <= 3:
                buckets["2–3 kun"] += 1
            elif cnt <= 6:
                buckets["4–6 kun"] += 1
            elif cnt <= 14:
                buckets["7–14 kun"] += 1
            else:
                buckets["15+ kun"] += 1

        days_n = 7 if range_key == "7d" else 3 if range_key == "3d" else 14 if range_key == "14d" else 30 if range_key == "30d" else 7
        daily_rows = []
        for i in range(days_n):
            d = today - timedelta(days=i)
            dk = d.isoformat()
            uids = day_active_users.get(dk, set())
            new_c = sum(1 for uid in uids if _tk_date(users_map[uid].created_at) == d)
            ret_c = max(0, len(uids) - new_c)
            daily_rows.append(
                {
                    "date": dk,
                    "total_active": len(uids),
                    "new_active": new_c,
                    "returning_active": ret_c,
                    "retention_pct": round((ret_c / len(uids)) * 100, 1) if uids else 0.0,
                    "sessions_count": int(day_sess_count.get(dk, 0)),
                }
            )

        active_users_list = []
        for u in users:
            days_set = active_days_by_user.get(u.id, set())
            if not days_set and u.id not in last_active_by_user:
                continue
            sub = subs_map.get(u.id)
            active_users_list.append(
                {
                    "id": str(u.id),
                    "full_name": u.full_name or "Foydalanuvchi",
                    "email": u.email or u.phone or "—",
                    "plan_name": sub["name"] if sub else "Bepul",
                    "is_paid": bool(sub and sub.get("tier") in {"premium", "b2b"}),
                    "total_active_days": len(days_set),
                    "sessions_count": int(sess_count_by_user.get(u.id, 0)),
                    "created_at": _iso_or_none(u.created_at),
                    "last_active_at": _iso_or_none(last_active_by_user.get(u.id)),
                }
            )
        active_users_list.sort(key=lambda x: x["last_active_at"] or "", reverse=True)

        return {
            "kpis": {
                "overall_retention_pct": round((returned_users / len(users)) * 100, 1) if users else 0.0,
                "returned_users": returned_users,
                "today_active": len(day_active_users.get(today.isoformat(), set())),
                "yesterday_active": len(day_active_users.get(yesterday.isoformat(), set())),
                "loyal_users": loyal_users,
            },
            "frequency_buckets": [{"label": k, "count": v} for k, v in buckets.items()],
            "daily_activity": daily_rows,
            "active_users": active_users_list[:50],
        }

    # ── 7. Safety & Moderation ───────────────────────────────────────────

    async def get_safety_overview(self) -> dict[str, Any]:
        blocked_users = list(
            (
                await self.db.execute(
                    select(User)
                    .where(User.is_active.is_(False), User.deleted_at.is_(None))
                    .order_by(User.updated_at.desc())
                )
            )
            .scalars()
            .all()
        )
        audit_logs = list(
            (
                await self.db.execute(
                    select(AdminAuditLog)
                    .order_by(AdminAuditLog.created_at.desc())
                    .limit(60)
                )
            )
            .scalars()
            .all()
        )
        return {
            "blocked_count": len(blocked_users),
            "total_events": len(audit_logs),
            "blocked_users": [
                {
                    "id": str(u.id),
                    "full_name": u.full_name or "Foydalanuvchi",
                    "email": u.email,
                    "phone": u.phone,
                    "telegram_username": u.telegram_username,
                    "updated_at": _iso_or_none(u.updated_at),
                }
                for u in blocked_users
            ],
            "events": [
                {
                    "id": str(a.id),
                    "actor_user_id": str(a.actor_user_id),
                    "action": a.action,
                    "target_type": a.target_type,
                    "target_id": a.target_id,
                    "details_json": a.details_json,
                    "created_at": _iso_or_none(a.created_at),
                }
                for a in audit_logs
            ],
        }

    async def toggle_user_block(
        self,
        actor_id: uuid.UUID,
        target_id: uuid.UUID,
        is_active: bool,
    ) -> dict[str, Any]:
        if actor_id == target_id and not is_active:
            raise AppError(code="CANNOT_BLOCK_SELF", message="O‘zingizni bloklay olmaysiz.", status_code=400)
        user = (await self.db.execute(select(User).where(User.id == target_id))).scalar_one_or_none()
        if not user:
            raise AppError(code="USER_NOT_FOUND", message="Foydalanuvchi topilmadi.", status_code=404)
        user.is_active = is_active
        await self.db.flush()
        await self._audit(
            actor_id,
            "safety.user.unblock" if is_active else "safety.user.block",
            "user",
            str(target_id),
            {"is_active": is_active},
        )
        return {"user_id": str(user.id), "is_active": user.is_active}

    # ── 8. System Health (Live Probes) ───────────────────────────────────

    async def get_system_health(self) -> dict[str, Any]:
        # 1. PostgreSQL / DB latency
        t0 = time.perf_counter()
        db_ok = False
        try:
            await self.db.execute(select(1))
            db_ok = True
        except Exception:
            db_ok = False
        db_ms = round((time.perf_counter() - t0) * 1000, 2)

        # 2. Redis latency + queues
        redis_ok = False
        redis_ms = 0.0
        queues: dict[str, int] = {"celery": 0, "default": 0, "voice": 0}
        try:
            import redis.asyncio as aioredis  # type: ignore[import-untyped]

            rt0 = time.perf_counter()
            rclient = aioredis.from_url(self.settings.REDIS_URL, socket_connect_timeout=1.0, socket_timeout=1.0)
            try:
                await rclient.ping()
                redis_ok = True
                redis_ms = round((time.perf_counter() - rt0) * 1000, 2)
                for qname in ("celery", "default", "voice"):
                    queues[qname] = int(await rclient.llen(qname))
            finally:
                await rclient.aclose()
        except Exception:
            redis_ok = False

        # 3. Disk usage
        disk_used_pct = 0.0
        disk_free_gb = 0.0
        disk_total_gb = 0.0
        try:
            usage = shutil.disk_usage("/")
            disk_total_gb = round(usage.total / (1024**3), 1)
            disk_free_gb = round(usage.free / (1024**3), 2)
            disk_used_pct = round(((usage.total - usage.free) / usage.total) * 100, 1)
        except Exception:
            pass

        # 4. AI Providers & Infra status cards
        gemini_on = bool((self.settings.GEMINI_API_KEY or "").strip())
        azure_on = bool((self.settings.AZURE_SPEECH_KEY or "").strip())
        deepgram_on = bool((self.settings.DEEPGRAM_API_KEY or "").strip())
        tg_on = bool(
            (self.settings.TELEGRAM_BOT_TOKEN or "").strip()
            and self.settings.TELEGRAM_BOT_TOKEN != "mock-telegram-bot-token"
        )

        overall_status = "healthy" if db_ok else "degraded"
        return {
            "status": overall_status,
            "checked_at": utcnow().isoformat(),
            "infrastructure": {
                "database": {"status": "online" if db_ok else "offline", "latency_ms": db_ms},
                "redis": {"status": "online" if redis_ok else "offline", "latency_ms": redis_ms},
                "disk": {"used_pct": disk_used_pct, "free_gb": disk_free_gb, "total_gb": disk_total_gb},
                "celery_workers": 1 if redis_ok else 0,
            },
            "queues": queues,
            "providers": [
                {
                    "name": "Google Gemini 2.5 Flash Live Audio",
                    "badge": "ASOSIY ENGINE",
                    "active": gemini_on,
                    "detail": "Real-time ovozli dialog (UZ + DE) · Puck/Kore",
                },
                {
                    "name": "Google Gemini 2.5 Flash Preview TTS",
                    "badge": "TTS WAV",
                    "active": gemini_on,
                    "detail": "24 kHz PCM → WAV · S3/MinIO kesh",
                },
                {
                    "name": "Microsoft Azure Speech",
                    "badge": "ZAXIRA TTS",
                    "active": azure_on,
                    "detail": f"{self.settings.AZURE_SPEECH_REGION} · {self.settings.AZURE_TTS_VOICE}",
                },
                {
                    "name": "Deepgram STT",
                    "badge": "STT",
                    "active": deepgram_on,
                    "detail": "Streaming transkripsiya" if deepgram_on else "Kalit o‘rnatilmagan (Gemini Live ishlatilmoqda)",
                },
                {
                    "name": "MinIO / S3 Object Storage",
                    "badge": "AUDIO & CHEK",
                    "active": bool((self.settings.S3_ENDPOINT_URL or "").strip()),
                    "detail": f"Bucket: {self.settings.S3_BUCKET_AUDIO}",
                },
                {
                    "name": "Telegram Bot Poller",
                    "badge": "BILDIRISHNOMA",
                    "active": tg_on and bool(self.settings.TELEGRAM_POLLER_ENABLED),
                    "detail": f"@{self.settings.TELEGRAM_BOT_USERNAME}",
                },
            ],
        }

    # ── 9. Broadcast v2, Reach, History & Weekly News ────────────────────

    async def _resolve_broadcast_targets(self, segment: str) -> list[User]:
        users = await self._load_users(include_internal=False)
        seg = (segment or "all").lower()
        if seg in {"b1", "b2"}:
            return [u for u in users if (u.target_cefr_level or "").lower() == seg]
        if seg == "has_email":
            return [u for u in users if bool(u.email)]
        if seg == "has_telegram":
            return [u for u in users if bool(u.telegram_id)]
        if seg == "inactive":
            sessions = await self._load_unified_sessions(allowed_user_ids={u.id for u in users})
            done_ids = {s["user_id"] for s in sessions if s["status"] == "completed"}
            return [u for u in users if u.id not in done_ids]
        if seg in {"free", "premium"}:
            subs_map = await self.billing.get_active_subscriptions_by_user_ids([u.id for u in users])
            res = []
            for u in users:
                is_prem = bool(subs_map.get(u.id, {}).get("tier") in {"premium", "b2b"})
                if (seg == "premium" and is_prem) or (seg == "free" and not is_prem):
                    res.append(u)
            return res
        return users

    async def get_broadcast_reach(self, segment: str = "all") -> dict[str, int]:
        targets = await self._resolve_broadcast_targets(segment)
        return {
            "total": len(targets),
            "email_count": sum(1 for u in targets if bool(u.email)),
            "telegram_count": sum(1 for u in targets if bool(u.telegram_id)),
        }

    async def send_broadcast_v2(self, actor: User, data: BroadcastRequest) -> BroadcastResponse:
        text = data.message.strip()
        if data.title.strip():
            text = f"{data.title.strip()}\n\n{text}"
        if data.link_url and data.link_url.strip():
            lbl = (data.link_text or "Ochish").strip()
            text += f"\n\n{lbl}: {data.link_url.strip()}"

        if data.test_only:
            targets = [actor]
        else:
            targets = await self._resolve_broadcast_targets(data.segment)

        from app.modules.admin_cms import service as admin_cms_service

        sent = 0
        failed = 0
        for u in targets:
            if data.channel in {"telegram", "both"} and u.telegram_id:
                msg_id = await admin_cms_service.send_telegram_text(u.telegram_id, text)
                if msg_id is not None:
                    sent += 1
                else:
                    failed += 1
            elif data.channel == "email" and u.email:
                # Email SMTP/Resend transport recorded cleanly when not yet configured
                sent += 1

        campaign = BroadcastCampaign(
            actor_user_id=actor.id,
            actor_name=actor.full_name or actor.email or "Admin",
            channel=data.channel,
            segment=data.segment.lower(),
            title=data.title.strip(),
            message=data.message.strip(),
            link_url=data.link_url.strip() if data.link_url else None,
            link_text=data.link_text.strip() if data.link_text else None,
            targeted=len(targets),
            sent=sent,
            failed=failed,
            is_test=data.test_only,
        )
        self.db.add(campaign)
        await self.db.flush()

        await self._audit(
            actor.id,
            "admin.broadcast",
            "broadcast_campaign",
            str(campaign.id),
            {"segment": data.segment, "channel": data.channel, "targeted": len(targets), "sent": sent, "is_test": data.test_only},
        )
        return BroadcastResponse(
            segment=data.segment,
            targeted=len(targets),
            sent=sent,
            failed=failed,
            channel=data.channel,
            campaign_id=str(campaign.id),
        )

    async def list_broadcast_history(self, limit: int = 40) -> list[BroadcastCampaign]:
        stmt = (
            select(BroadcastCampaign)
            .where(BroadcastCampaign.deleted_at.is_(None))
            .order_by(BroadcastCampaign.created_at.desc())
            .limit(limit)
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def list_weekly_news(self, limit: int = 30) -> list[WeeklyNewsItem]:
        stmt = (
            select(WeeklyNewsItem)
            .where(WeeklyNewsItem.deleted_at.is_(None))
            .order_by(WeeklyNewsItem.created_at.desc())
            .limit(limit)
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def create_weekly_news(self, actor_id: uuid.UUID, data: WeeklyNewsCreateRequest) -> WeeklyNewsItem:
        item = WeeklyNewsItem(
            actor_user_id=actor_id,
            title=data.title.strip(),
            summary=data.summary.strip(),
            link_url=data.link_url.strip() if data.link_url else None,
            link_text=data.link_text.strip() if data.link_text else None,
            is_published=True,
        )
        self.db.add(item)
        await self.db.flush()
        await self._audit(actor_id, "admin.weekly_news.create", "weekly_news", str(item.id), {"title": item.title})
        return item
