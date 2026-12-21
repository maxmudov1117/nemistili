"""Notification channel dispatcher adapters (Telegram Bot, SMS, Email)."""

from __future__ import annotations

from abc import ABC, abstractmethod

import httpx

from app.core.config import get_settings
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
        settings = get_settings()
        token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
        if not token or token == "mock-telegram-bot-token":
            logger.info("Telegram bot reminder dispatched (mock mode)", extra={"recipient": recipient})
            return True

        url = f"https://api.telegram.org/bot{token}/sendMessage"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    url,
                    json={
                        "chat_id": str(recipient),
                        "text": message,
                        "disable_web_page_preview": True,
                    },
                )
            if resp.status_code == 200:
                return True
            logger.warning(
                "Telegram bot reminder returned non-200",
                extra={"status_code": resp.status_code, "body": resp.text[:200]},
            )
            return False
        except Exception as exc:
            logger.warning("Telegram bot reminder failed", extra={"error": str(exc)})
            return False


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
