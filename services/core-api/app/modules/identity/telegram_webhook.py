"""Telegram Bot Webhook route (/v1/telegram/webhook) with secret token verification."""

from __future__ import annotations

import hmac
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.logging import get_logger
from app.modules.identity.dependencies import AuthContext, require_roles
from app.modules.identity.models import UserRole
from app.modules.identity.telegram_poller import (
    configure_telegram_menu_button,
    configure_telegram_webhook,
    process_telegram_update,
)

logger = get_logger("sprachwerk.identity.telegram_webhook")

router = APIRouter(prefix="/telegram", tags=["Telegram Bot Webhook"])


class SetupMiniAppRequest(BaseModel):
    miniapp_url: str | None = None
    webhook_url: str | None = None
    button_text: str = "doycha"


@router.post("/webhook")
async def telegram_bot_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Receive Telegram Bot API updates strictly authenticated via X-Telegram-Bot-Api-Secret-Token."""
    settings = get_settings()
    expected_secret = (settings.TELEGRAM_WEBHOOK_SECRET_TOKEN or "").strip()
    if not expected_secret:
        raise AppError(
            code="WEBHOOK_NOT_CONFIGURED",
            message="Telegram webhook secret token is not configured.",
            status_code=503,
        )

    received_secret = (x_telegram_bot_api_secret_token or "").strip()
    if not received_secret or not hmac.compare_digest(expected_secret, received_secret):
        raise AppError(
            code="INVALID_WEBHOOK_SECRET",
            message="Invalid Telegram webhook secret token.",
            status_code=403,
        )

    try:
        update: dict[str, Any] = await request.json()
    except ValueError as exc:
        raise AppError(code="INVALID_JSON", message="Malformed webhook payload.", status_code=400) from exc

    bot_token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    async with httpx.AsyncClient(timeout=15.0) as client:
        await process_telegram_update(update, bot_token, client, db_session=db)

    return {"ok": True}


@router.post("/admin/setup-miniapp")
async def admin_setup_miniapp(
    body: SetupMiniAppRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.SUPER_ADMIN)),
):
    """Configure Telegram Bot chat menu button (and optional webhook) from .env settings."""
    settings = get_settings()
    bot_token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    if not bot_token or bot_token.startswith("mock-"):
        raise AppError(
            code="TELEGRAM_NOT_CONFIGURED",
            message="TELEGRAM_BOT_TOKEN is not configured.",
            status_code=503,
        )

    miniapp_url = (body.miniapp_url or settings.TELEGRAM_MINIAPP_URL or "").strip()
    if not miniapp_url.startswith("https://"):
        raise AppError(
            code="INVALID_MINIAPP_URL",
            message="TELEGRAM_MINIAPP_URL must be an HTTPS URL.",
            status_code=400,
        )

    results: dict[str, Any] = {
        "menu_button": await configure_telegram_menu_button(
            bot_token=bot_token,
            miniapp_url=miniapp_url,
            button_text=body.button_text,
        )
    }

    webhook_url = (body.webhook_url or "").strip()
    if webhook_url:
        secret_token = (settings.TELEGRAM_WEBHOOK_SECRET_TOKEN or "").strip()
        if not secret_token:
            raise AppError(
                code="WEBHOOK_NOT_CONFIGURED",
                message="TELEGRAM_WEBHOOK_SECRET_TOKEN must be set before registering webhook.",
                status_code=400,
            )
        if not webhook_url.startswith("https://"):
            raise AppError(
                code="INVALID_WEBHOOK_URL",
                message="Webhook URL must use HTTPS.",
                status_code=400,
            )
        results["webhook"] = await configure_telegram_webhook(
            bot_token=bot_token,
            webhook_url=webhook_url,
            secret_token=secret_token,
        )

    return results
