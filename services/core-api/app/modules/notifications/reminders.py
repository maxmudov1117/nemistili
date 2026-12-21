"""Automated Telegram reminders for subscription expiry (<= 3 days) and daily streak."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.modules.billing.models import Plan, Subscription, SubscriptionStatus
from app.modules.identity.models import User
from app.modules.notifications.models import NotificationLog
from app.modules.notifications.schemas import SendNotificationRequest
from app.modules.notifications.service import NotificationService
from app.modules.practice.models import DailySpeakingSession, LiveAttemptResult

TASHKENT_OFFSET = timedelta(hours=5)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _tashkent_today_start_utc(now_utc: datetime) -> datetime:
    local_now = now_utc + TASHKENT_OFFSET
    local_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    return local_start - TASHKENT_OFFSET


async def run_subscription_expiry_reminders(db: AsyncSession) -> dict[str, int]:
    """Notify Telegram-linked paid users whose subscription expires within the next 3 days."""
    settings = get_settings()
    now_utc = _as_utc(utcnow()) or utcnow()
    window_end = now_utc + timedelta(days=3)
    dedup_since = now_utc - timedelta(hours=24)

    stmt = (
        select(Subscription, User, Plan)
        .join(User, User.id == Subscription.user_id)
        .join(Plan, Plan.id == Subscription.plan_id)
        .where(
            Subscription.status == SubscriptionStatus.ACTIVE.value,
            Subscription.deleted_at.is_(None),
            User.deleted_at.is_(None),
            User.telegram_id.is_not(None),
            Plan.tier.in_(["premium", "b2b"]),
        )
    )
    rows = list((await db.execute(stmt)).all())

    recent_logs_stmt = select(NotificationLog.user_id).where(
        NotificationLog.template_key == "sub_expiry_3d",
        NotificationLog.created_at >= dedup_since,
    )
    already_sent_ids = {uid for (uid,) in (await db.execute(recent_logs_stmt)).all()}

    notifier = NotificationService(db)
    app_url = (settings.APP_URL or "http://localhost:3000").rstrip("/")
    targeted = 0
    sent = 0
    failed = 0

    for sub, user, plan in rows:
        period_end = _as_utc(sub.current_period_end)
        if period_end is None or period_end <= now_utc or period_end > window_end:
            continue
        if user.id in already_sent_ids:
            continue
        targeted += 1
        days_left = max(1, math.ceil((period_end - now_utc).total_seconds() / 86400))
        msg = (
            f"Salom, {user.full_name}!\n\n"
            f"Sizning «{plan.name}» obunangiz tugashiga {days_left} kun qoldi.\n"
            f"Mashqlar va daqiqalar uzilib qolmasligi uchun tarifni yangilang:\n{app_url}/pricing"
        )
        log = await notifier.dispatch(
            SendNotificationRequest(
                user_id=user.id,
                channel="telegram",
                recipient=str(user.telegram_id),
                template_key="sub_expiry_3d",
                message=msg,
            )
        )
        already_sent_ids.add(user.id)
        if log.status == "sent":
            sent += 1
        else:
            failed += 1

    await db.flush()
    return {"targeted": targeted, "sent": sent, "failed": failed}


async def run_daily_streak_reminders(db: AsyncSession) -> dict[str, int]:
    """Remind recently active Telegram-linked users who have not practiced today (UTC+5)."""
    settings = get_settings()
    now_utc = _as_utc(utcnow()) or utcnow()
    today_start_utc = _tashkent_today_start_utc(now_utc)
    lookback_start = now_utc - timedelta(days=14)

    # Users active in last 14 days
    recent_daily_uids = {
        uid
        for (uid,) in (
            await db.execute(
                select(DailySpeakingSession.user_id).where(
                    DailySpeakingSession.started_at >= lookback_start,
                    DailySpeakingSession.deleted_at.is_(None),
                )
            )
        ).all()
    }
    recent_attempt_uids = {
        uid
        for (uid,) in (
            await db.execute(
                select(LiveAttemptResult.user_id).where(
                    LiveAttemptResult.created_at >= lookback_start,
                    LiveAttemptResult.deleted_at.is_(None),
                )
            )
        ).all()
    }
    active_recent_uids = recent_daily_uids | recent_attempt_uids
    if not active_recent_uids:
        return {"targeted": 0, "sent": 0, "failed": 0}

    # Users who already practiced today (UTC+5)
    today_daily_uids = {
        uid
        for (uid,) in (
            await db.execute(
                select(DailySpeakingSession.user_id).where(
                    DailySpeakingSession.started_at >= today_start_utc,
                    DailySpeakingSession.deleted_at.is_(None),
                )
            )
        ).all()
    }
    today_attempt_uids = {
        uid
        for (uid,) in (
            await db.execute(
                select(LiveAttemptResult.user_id).where(
                    LiveAttemptResult.created_at >= today_start_utc,
                    LiveAttemptResult.deleted_at.is_(None),
                )
            )
        ).all()
    }
    already_practiced_uids = today_daily_uids | today_attempt_uids

    # Deduplicate reminders sent since Tashkent today start
    already_reminded_uids = {
        uid
        for (uid,) in (
            await db.execute(
                select(NotificationLog.user_id).where(
                    NotificationLog.template_key == "daily_streak",
                    NotificationLog.created_at >= today_start_utc,
                )
            )
        ).all()
    }

    candidate_uids = active_recent_uids - already_practiced_uids - already_reminded_uids
    if not candidate_uids:
        return {"targeted": 0, "sent": 0, "failed": 0}

    users = list(
        (
            await db.execute(
                select(User).where(
                    User.id.in_(list(candidate_uids)),
                    User.telegram_id.is_not(None),
                    User.deleted_at.is_(None),
                )
            )
        )
        .scalars()
        .all()
    )

    notifier = NotificationService(db)
    app_url = (settings.APP_URL or "http://localhost:3000").rstrip("/")
    targeted = 0
    sent = 0
    failed = 0

    for user in users:
        targeted += 1
        msg = (
            f"Salom, {user.full_name}!\n\n"
            f"Bugungi 3 daqiqalik nemischa suhbat hali bajarilmadi. "
            f"Streak uzilib qolmasligi uchun Gaplashish bo‘limiga kiring:\n{app_url}/sprechen"
        )
        log = await notifier.dispatch(
            SendNotificationRequest(
                user_id=user.id,
                channel="telegram",
                recipient=str(user.telegram_id),
                template_key="daily_streak",
                message=msg,
            )
        )
        if log.status == "sent":
            sent += 1
        else:
            failed += 1

    await db.flush()
    return {"targeted": targeted, "sent": sent, "failed": failed}


async def run_all_scheduled_reminders(db: AsyncSession) -> dict[str, Any]:
    expiry = await run_subscription_expiry_reminders(db)
    streak = await run_daily_streak_reminders(db)
    return {
        "expiry_targeted": expiry["targeted"],
        "expiry_sent": expiry["sent"],
        "expiry_failed": expiry["failed"],
        "streak_targeted": streak["targeted"],
        "streak_sent": streak["sent"],
        "streak_failed": streak["failed"],
    }
