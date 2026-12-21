"""Celery tasks for automated Telegram subscription expiry and daily streak reminders."""

from __future__ import annotations

import asyncio
from typing import Any

from app.celery_app import celery_app
from app.core.database import async_session_factory
from app.modules.notifications.reminders import (
    run_daily_streak_reminders,
    run_subscription_expiry_reminders,
)


async def _exec_expiry() -> dict[str, int]:
    async with async_session_factory() as db:
        result = await run_subscription_expiry_reminders(db)
        await db.commit()
        return result


async def _exec_streak() -> dict[str, int]:
    async with async_session_factory() as db:
        result = await run_daily_streak_reminders(db)
        await db.commit()
        return result


@celery_app.task(name="notifications.run_subscription_expiry_reminders")
def task_run_subscription_expiry_reminders() -> dict[str, Any]:
    return asyncio.run(_exec_expiry())


@celery_app.task(name="notifications.run_daily_streak_reminders")
def task_run_daily_streak_reminders() -> dict[str, Any]:
    return asyncio.run(_exec_streak())
