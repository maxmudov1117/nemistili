"""Unified quota enforcement & unit-economics protection for Speaking, Writing, and Placement."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.analytics_events.service import AnalyticsService
from app.modules.billing.models import Plan, Subscription, SubscriptionStatus
from app.modules.billing.service import BillingService
from app.modules.identity.models import User, UserRole
from app.modules.practice.models import (
    DailySpeakingSession,
    LiveAttemptResult,
    PlacementSession,
)

MAX_LIVE_CALL_SECONDS = 360  # Hard 6-minute cap per live voice call

DEFAULT_FREEMIUM_SPEAKING_MIN = 5
DEFAULT_FREEMIUM_WRITING = 2
DEFAULT_FREEMIUM_PLACEMENT = 1
DEFAULT_FREEMIUM_MOCK_SPEAKING = 1
FREEMIUM_MOCK_REPLIES_PER_DAY = 15  # each reply is a paid AI request


def is_unlimited_admin(user: User) -> bool:
    roles = user.roles or []
    return UserRole.SUPER_ADMIN.value in roles


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


async def _resolve_user_plan_limits(
    db: AsyncSession,
    user: User,
) -> tuple[str, str, str, int, int | None, int | None, datetime | None, datetime | None]:
    """Return (plan_code, plan_name, plan_tier, speaking_limit_min, writing_limit, placement_limit, period_start, period_end)."""
    billing = BillingService(db)
    sub_info = await billing.get_active_subscription_for_user(user.id)

    plan_code = "freemium"
    plan_name = "Freemium"
    plan_tier = "freemium"
    speaking_min = DEFAULT_FREEMIUM_SPEAKING_MIN
    writing_limit: int | None = DEFAULT_FREEMIUM_WRITING
    placement_limit: int | None = DEFAULT_FREEMIUM_PLACEMENT
    period_start: datetime | None = None
    period_end: datetime | None = None

    if sub_info:
        plan_code = str(sub_info.get("code") or "standart")
        plan_name = str(sub_info.get("name") or "Standart")
        plan_tier = str(sub_info.get("tier") or "freemium")

        plan_row = (
            await db.execute(select(Plan).where(Plan.code == plan_code, Plan.deleted_at.is_(None)))
        ).scalar_one_or_none()
        feat = (plan_row.features_json if plan_row else None) or {}

        raw_sp = feat.get("speaking_minutes_limit", feat.get("ai_speaking_monthly"))
        if raw_sp is not None and str(raw_sp).isdigit():
            speaking_min = max(0, int(raw_sp))
        elif plan_tier in {"premium", "b2b"}:
            speaking_min = 90

        raw_wr = feat.get("ai_writing_monthly")
        if raw_wr == "unlimited":
            writing_limit = None
        elif raw_wr is not None and str(raw_wr).isdigit():
            writing_limit = max(0, int(raw_wr))
        elif plan_tier in {"premium", "b2b"}:
            writing_limit = 30

        raw_pl = feat.get("placement_limit")
        if plan_tier in {"premium", "b2b"} and raw_pl is None:
            placement_limit = None
        elif raw_pl is not None and str(raw_pl).isdigit():
            placement_limit = max(0, int(raw_pl))

        # Parse active subscription period boundaries
        raw_ps = sub_info.get("current_period_start")
        if isinstance(raw_ps, str) and raw_ps:
            period_start = _as_utc(datetime.fromisoformat(raw_ps))
        raw_pe = sub_info.get("current_period_end")
        if isinstance(raw_pe, str) and raw_pe:
            period_end = _as_utc(datetime.fromisoformat(raw_pe))

        if plan_tier not in {"premium", "b2b"}:
            # A free subscription can be re-created at will, so its start date must not reset usage.
            period_start = None

        if plan_tier in {"premium", "b2b"} and period_start is None:
            sub_stmt = (
                select(Subscription.current_period_start)
                .where(
                    Subscription.user_id == user.id,
                    Subscription.status.in_([SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIAL.value]),
                    Subscription.deleted_at.is_(None),
                )
                .order_by(Subscription.current_period_end.desc())
                .limit(1)
            )
            ps = (await db.execute(sub_stmt)).scalar_one_or_none()
            period_start = _as_utc(ps) or (utcnow() - timedelta(days=30))
    else:
        # Check if DB has custom freemium plan configured
        free_plan = (
            await db.execute(select(Plan).where(Plan.code == "freemium", Plan.deleted_at.is_(None)))
        ).scalar_one_or_none()
        if free_plan and free_plan.features_json:
            feat = free_plan.features_json
            if str(feat.get("speaking_minutes_limit", "")).isdigit():
                speaking_min = int(feat["speaking_minutes_limit"])
            if str(feat.get("ai_writing_monthly", "")).isdigit():
                writing_limit = int(feat["ai_writing_monthly"])
            if str(feat.get("placement_limit", "")).isdigit():
                placement_limit = int(feat["placement_limit"])

    return (
        plan_code,
        plan_name,
        plan_tier,
        speaking_min,
        writing_limit,
        placement_limit,
        period_start,
        period_end,
    )


async def _sum_speaking_seconds(
    db: AsyncSession,
    user_id,
    since: datetime | None,
) -> int:
    stmt = select(func.coalesce(func.sum(DailySpeakingSession.duration_sec), 0)).where(
        DailySpeakingSession.user_id == user_id,
        DailySpeakingSession.deleted_at.is_(None),
    )
    if since is not None:
        stmt = stmt.where(DailySpeakingSession.started_at >= since)
    return int((await db.execute(stmt)).scalar_one() or 0)


async def get_user_quota_summary(db: AsyncSession, user: User) -> dict[str, Any]:
    unlimited = is_unlimited_admin(user)
    plan_code, plan_name, plan_tier, plan_min, writing_limit, placement_limit, period_start, period_end = (
        await _resolve_user_plan_limits(db, user)
    )

    used_sec = await _sum_speaking_seconds(db, user.id, period_start)
    plan_limit_sec = max(0, plan_min * 60)
    plan_remaining_sec = max(0, plan_limit_sec - used_sec)
    bonus_min = max(0, int(user.bonus_minutes or 0))
    total_remaining_sec = plan_remaining_sec + (bonus_min * 60)

    writing_since = period_start or (utcnow() - timedelta(days=30))
    writing_used = int(
        (
            await db.execute(
                select(func.count(LiveAttemptResult.id)).where(
                    LiveAttemptResult.user_id == user.id,
                    LiveAttemptResult.module == "schreiben",
                    LiveAttemptResult.created_at >= writing_since,
                    LiveAttemptResult.deleted_at.is_(None),
                )
            )
        ).scalar_one()
        or 0
    )

    placement_used = int(
        (
            await db.execute(
                select(func.count(PlacementSession.id)).where(
                    PlacementSession.user_id == user.id,
                    PlacementSession.status == "completed",
                    PlacementSession.deleted_at.is_(None),
                )
            )
        ).scalar_one()
        or 0
    )

    mock_speaking_used = int(
        (
            await db.execute(
                select(func.count(LiveAttemptResult.id)).where(
                    LiveAttemptResult.user_id == user.id,
                    LiveAttemptResult.module == "sprechen",
                    LiveAttemptResult.deleted_at.is_(None),
                )
            )
        ).scalar_one()
        or 0
    )
    mock_speaking_limit: int | None = (
        None if (unlimited or plan_tier in {"premium", "b2b"}) else DEFAULT_FREEMIUM_MOCK_SPEAKING
    )

    now_utc = _as_utc(utcnow()) or utcnow()
    days_remaining = (
        max(0, math.ceil((period_end - now_utc).total_seconds() / 86400))
        if period_end is not None
        else None
    )

    return {
        "is_unlimited": unlimited,
        "plan_code": plan_code,
        "plan_name": plan_name,
        "plan_tier": plan_tier,
        "current_period_start": period_start.isoformat() if period_start else None,
        "current_period_end": period_end.isoformat() if period_end else None,
        "days_remaining": days_remaining,
        "speaking_plan_limit_min": plan_min,
        "speaking_used_min": round(used_sec / 60.0, 1),
        "speaking_used_sec": used_sec,
        "speaking_plan_remaining_sec": plan_remaining_sec,
        "bonus_minutes": bonus_min,
        "speaking_total_remaining_sec": 999_999 if unlimited else total_remaining_sec,
        "speaking_total_remaining_min": 999 if unlimited else round(total_remaining_sec / 60.0, 1),
        "max_call_sec": MAX_LIVE_CALL_SECONDS,
        "writing_used": writing_used,
        "writing_limit": None if unlimited else writing_limit,
        "writing_remaining": None if (unlimited or writing_limit is None) else max(0, writing_limit - writing_used),
        "placement_used": placement_used,
        "placement_limit": None if unlimited else placement_limit,
        "mock_speaking_used": mock_speaking_used,
        "mock_speaking_limit": mock_speaking_limit,
    }


async def deduct_speaking_overflow_bonus(
    db: AsyncSession,
    user: User,
    newly_added_sec: int,
) -> int:
    """Deduct bonus minutes ONLY for the seconds that overflowed the active plan quota.

    Must be called AFTER the session's duration_sec has been incremented by newly_added_sec.
    """
    if is_unlimited_admin(user) or newly_added_sec <= 0:
        return 0

    _, _, _, plan_min, _, _, period_start, _ = await _resolve_user_plan_limits(db, user)
    plan_limit_sec = max(0, plan_min * 60)

    total_after = await _sum_speaking_seconds(db, user.id, period_start)
    total_before = max(0, total_after - newly_added_sec)

    overflow_after = max(0, total_after - plan_limit_sec)
    overflow_before = max(0, total_before - plan_limit_sec)
    overflow_delta = max(0, overflow_after - overflow_before)
    if overflow_delta <= 0:
        return 0

    deduct_min = math.ceil(overflow_delta / 60.0)
    current_bonus = max(0, int(user.bonus_minutes or 0))
    new_bonus = max(0, current_bonus - deduct_min)
    user.bonus_minutes = new_bonus
    await db.flush()
    return current_bonus - new_bonus


def speaking_quota_message(summary: dict[str, Any]) -> str:
    if summary["plan_tier"] in {"premium", "b2b"}:
        return (
            "Tarifingizdagi Speaking daqiqalari tugadi. "
            "Davom etish uchun Kuymas +60 daqiqa (25 000 so'm) paketini oling yoki tarifingizni yangilang."
        )
    return (
        "5 daqiqalik bepul Speaking sinovi tugadi. "
        "Davom etish uchun Standart (90 daq · 39 000 so'm), Pro (220 daq · 79 000 so'm) yoki "
        "Kuymas +60 daqiqa (25 000 so'm) paketini tanlang."
    )


async def enforce_speaking_quota(db: AsyncSession, user: User) -> dict[str, Any]:
    summary = await get_user_quota_summary(db, user)
    if not summary["is_unlimited"] and summary["speaking_total_remaining_sec"] <= 5:
        raise AppError(
            code="SPEAKING_QUOTA_EXCEEDED",
            message=speaking_quota_message(summary),
            status_code=429,
        )
    return summary


async def enforce_writing_quota(db: AsyncSession, user: User) -> None:
    summary = await get_user_quota_summary(db, user)
    limit = summary["writing_limit"]
    if not summary["is_unlimited"] and limit is not None and summary["writing_used"] >= limit:
        raise AppError(
            code="WRITING_QUOTA_EXCEEDED",
            message=(
                f"Oylik Schreiben AI tekshiruv limiti ({limit} ta) tugadi. "
                "Ko'proq tekshiruv uchun Standart yoki Pro tarifga o'ting."
            ),
            status_code=429,
        )


async def enforce_placement_quota(db: AsyncSession, user: User) -> None:
    summary = await get_user_quota_summary(db, user)
    limit = summary["placement_limit"]
    if not summary["is_unlimited"] and limit is not None and summary["placement_used"] >= limit:
        raise AppError(
            code="PLACEMENT_QUOTA_EXCEEDED",
            message=(
                "Bepul tarifda 1 ta Daraja testi mavjud. "
                "Qayta topshirish uchun Standart yoki Pro tarifga o'ting."
            ),
            status_code=429,
        )


async def enforce_mock_speaking_quota(db: AsyncSession, user: User) -> dict[str, Any]:
    summary = await get_user_quota_summary(db, user)
    limit = summary["mock_speaking_limit"]
    if not summary["is_unlimited"] and limit is not None and summary["mock_speaking_used"] >= limit:
        raise AppError(
            code="SPEAKING_MOCK_QUOTA_EXCEEDED",
            message=(
                "Bepul tarifda 1 ta Sprechen Mock imtihoni mavjud. "
                "Cheksiz Mock imtihonlar uchun Standart (39 000 so'm) yoki Pro (79 000 so'm) tarifga o'ting."
            ),
            status_code=429,
        )
    return summary


async def enforce_mock_reply_quota(db: AsyncSession, user: User) -> None:
    """Free learners get a bounded number of examiner replies; grading stays available."""
    summary = await enforce_mock_speaking_quota(db, user)
    if summary["mock_speaking_limit"] is None:
        return
    used = await AnalyticsService(db).count_user_ai_requests(
        user.id, module_code="sprechen", since=utcnow() - timedelta(days=1)
    )
    if used >= FREEMIUM_MOCK_REPLIES_PER_DAY:
        raise AppError(
            code="SPEAKING_MOCK_REPLY_LIMIT",
            message=(
                f"Bepul Mock imtihonda kuniga {FREEMIUM_MOCK_REPLIES_PER_DAY} ta javob berish mumkin. "
                "Natijani ko'rish uchun sessiyani yakunlang yoki Standart / Pro tarifga o'ting."
            ),
            status_code=429,
        )
