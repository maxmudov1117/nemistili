"""Celery tasks for automated Telegram subscription expiry and daily streak reminders."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.celery_app import celery_app
from app.core.database import get_engine, get_session_factory
from app.modules.notifications.reminders import (
    run_daily_streak_reminders,
    run_subscription_expiry_reminders,
)


async def _run_with_session(job: Callable[[AsyncSession], Awaitable[dict[str, int]]]) -> dict[str, int]:
    try:
        async with get_session_factory()() as db:
            result = await job(db)
            await db.commit()
            return result
    finally:
        # Every task gets its own event loop; pooled connections cannot be reused by the next one.
        await get_engine().dispose()


@celery_app.task(name="notifications.run_subscription_expiry_reminders")
def task_run_subscription_expiry_reminders() -> dict[str, Any]:
    return asyncio.run(_run_with_session(run_subscription_expiry_reminders))


@celery_app.task(name="notifications.run_daily_streak_reminders")
def task_run_daily_streak_reminders() -> dict[str, Any]:
    return asyncio.run(_run_with_session(run_daily_streak_reminders))
