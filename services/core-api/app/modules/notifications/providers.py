"""Notification channel dispatcher adapters (Telegram Bot, SMS, Email)."""

from __future__ import annotations

from abc import ABC, abstractmethod

from app.core.logging import get_logger

logger = get_logger("sprachwerk.notifications.providers")


class NotificationChannelAdapter(ABC):
    channel: str

    @abstractmethod
    async def send(self, recipient: str, message: str) -> bool:
        """Deliver notification through channel."""


class TelegramBotNotificationAdapter(NotificationChannelAdapter):
    channel = "telegram"

    async def send(self, recipient: str, message: str) -> bool:
        logger.info("Telegram bot reminder dispatched", extra={"recipient": recipient})
        return True


class SMSNotificationAdapter(NotificationChannelAdapter):
    channel = "sms"

    async def send(self, recipient: str, message: str) -> bool:
        logger.info("SMS reminder dispatched", extra={"phone": recipient})
        return True


class EmailNotificationAdapter(NotificationChannelAdapter):
    channel = "email"

    async def send(self, recipient: str, message: str) -> bool:
        logger.info("Email reminder dispatched", extra={"email": recipient})
        return True


DISPATCHERS: dict[str, NotificationChannelAdapter] = {
    "telegram": TelegramBotNotificationAdapter(),
    "sms": SMSNotificationAdapter(),
    "email": EmailNotificationAdapter(),
}
