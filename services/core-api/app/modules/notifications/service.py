"""Notifications module service interface and router."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.logging import mask_pii_text
from app.modules.notifications.models import NotificationLog
from app.modules.notifications.providers import DISPATCHERS
from app.modules.notifications.schemas import SendNotificationRequest


class NotificationService:
    """Declared internal service interface for the `notifications` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def dispatch(self, data: SendNotificationRequest) -> NotificationLog:
        adapter = DISPATCHERS.get(data.channel)
        if not adapter:
            raise AppError(code="INVALID_CHANNEL", message=f"Unsupported channel '{data.channel}'.", status_code=400)

        delivered = await adapter.send(data.recipient, data.message)
        masked = mask_pii_text(data.recipient)
        if masked == data.recipient and len(data.recipient) > 4:
            masked = f"{data.recipient[:2]}***{data.recipient[-2:]}"

        log = NotificationLog(
            user_id=data.user_id,
            channel=data.channel,
            recipient_masked=masked,
            template_key=data.template_key,
            message_preview=data.message[:200],
            status="sent" if delivered else "failed",
        )
        self.db.add(log)
        await self.db.flush()
        return log

    async def list_for_user(self, user_id: uuid.UUID) -> list[NotificationLog]:
        stmt = (
            select(NotificationLog)
            .where(NotificationLog.user_id == user_id)
            .order_by(NotificationLog.created_at.desc())
            .limit(50)
        )
        return list((await self.db.execute(stmt)).scalars().all())
