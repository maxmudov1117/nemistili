"""Celery application configuration for asynchronous AI assessment & background jobs."""

from __future__ import annotations

from celery import Celery
from celery.schedules import crontab

from app.core.config import get_settings
from app.core.logging import silence_http_request_logs

settings = get_settings()
silence_http_request_logs()

celery_app = Celery(
    "sprachwerk_core_api",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.modules.assessment.tasks",
        "app.modules.notifications.tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    # Workers consume `high,default,low`; without this, tasks go to an unread `celery` queue.
    task_default_queue="default",
    task_always_eager=settings.CELERY_TASK_ALWAYS_EAGER,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        # 05:00 UTC = 10:00 Toshkent — subscription expiry <= 3 days
        "telegram-subscription-expiry-daily": {
            "task": "notifications.run_subscription_expiry_reminders",
            "schedule": crontab(hour=5, minute=0),
        },
        # 14:00 UTC = 19:00 Toshkent — daily streak reminder
        "telegram-daily-streak-evening": {
            "task": "notifications.run_daily_streak_reminders",
            "schedule": crontab(hour=14, minute=0),
        },
    },
)
