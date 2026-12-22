"""Authentication provider adapters: Telegram Bot HMAC-SHA256, Google OAuth, and Eskiz/Mock SMS OTP."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
from typing import Any
from urllib.parse import parse_qsl

import httpx

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import get_logger

logger = get_logger("sprachwerk.identity.providers")


def verify_telegram_login_hash(payload: dict[str, Any], bot_token: str | None = None) -> dict[str, Any]:
    """Verify official Telegram Login Widget / Bot auth HMAC-SHA256 signature.

    Specification: https://core.telegram.org/widgets/login#checking-authorization
    1. Exclude `hash` (and non-Telegram fields like `birth_date`, `device_name`).
    2. Sort remaining keys alphabetically and join as `key=value` with `\\n`.
    3. Compute `secret_key = SHA256(bot_token)`.
    4. Compute `HMAC-SHA256(secret_key, data_check_string).hexdigest()` and compare in constant time.
    5. Verify `auth_date` is not older than `TELEGRAM_AUTH_MAX_AGE_SECONDS`.
    """
    settings = get_settings()
    token = bot_token or settings.TELEGRAM_BOT_TOKEN
    received_hash = payload.get("hash")
    if not received_hash:
        raise AppError(code="TELEGRAM_AUTH_INVALID", message="Missing Telegram auth hash.", status_code=401)

    allowed_tg_fields = {"id", "first_name", "last_name", "username", "photo_url", "auth_date"}
    data_items = [
        f"{k}={v}"
        for k, v in sorted(payload.items())
        if k in allowed_tg_fields and v is not None
    ]
    data_check_string = "\n".join(data_items)
    secret_key = hashlib.sha256(token.encode("utf-8")).digest()
    expected_hash = hmac.new(
        secret_key,
        data_check_string.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_hash, str(received_hash)):
        raise AppError(
            code="TELEGRAM_AUTH_INVALID",
            message="Invalid Telegram login signature.",
            status_code=401,
        )

    auth_date = int(payload.get("auth_date", 0))
    now = int(time.time())
    if now - auth_date > settings.TELEGRAM_AUTH_MAX_AGE_SECONDS or auth_date > now + 300:
        raise AppError(
            code="TELEGRAM_AUTH_EXPIRED",
            message="Telegram authentication payload has expired.",
            status_code=401,
        )

    return {
        "telegram_id": str(payload["id"]),
        "first_name": payload.get("first_name", ""),
        "last_name": payload.get("last_name") or "",
        "username": payload.get("username"),
    }


def verify_telegram_webapp_init_data(init_data: str, bot_token: str | None = None) -> dict[str, Any]:
    """Verify Telegram Mini App `window.Telegram.WebApp.initData` via HMAC-SHA256.

    Specification: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
    1. Parse query string with `parse_qsl(..., keep_blank_values=True)`.
    2. Extract and exclude `hash`.
    3. Sort remaining key=value pairs alphabetically and join with `\\n`.
    4. Compute `secret_key = HMAC-SHA256(key=b"WebAppData", msg=bot_token)`.
    5. Compute `expected_hash = HMAC-SHA256(secret_key, data_check_string).hexdigest()`
       and compare with `hmac.compare_digest`.
    6. Strictly verify `auth_date` freshness (`TELEGRAM_INITDATA_MAX_AGE_SECONDS`).
    7. Parse `user` JSON strictly from the verified `initData` string (never trust `initDataUnsafe`).
    """
    settings = get_settings()
    token = (bot_token or settings.TELEGRAM_BOT_TOKEN or "").strip()
    raw = (init_data or "").strip()
    if not raw:
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Missing Telegram Mini App initData.",
            status_code=401,
        )
    if not token:
        raise AppError(
            code="TELEGRAM_NOT_CONFIGURED",
            message="Telegram bot token is not configured.",
            status_code=503,
        )

    pairs = parse_qsl(raw, keep_blank_values=True)
    data_map: dict[str, str] = {}
    for k, v in pairs:
        data_map[k] = v

    received_hash = data_map.pop("hash", None)
    if not received_hash:
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Missing hash in Telegram initData.",
            status_code=401,
        )

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(data_map.items()))
    secret_key = hmac.new(b"WebAppData", token.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(
        secret_key,
        data_check_string.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_hash, received_hash):
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Invalid Telegram Mini App signature.",
            status_code=401,
        )

    try:
        auth_date = int(data_map.get("auth_date", "0"))
    except ValueError as exc:
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Invalid auth_date in Telegram initData.",
            status_code=401,
        ) from exc

    now = int(time.time())
    max_age = settings.TELEGRAM_INITDATA_MAX_AGE_SECONDS
    if auth_date <= 0 or now - auth_date > max_age or auth_date > now + 60:
        raise AppError(
            code="TELEGRAM_INITDATA_EXPIRED",
            message="Telegram Mini App session has expired. Please reopen the app.",
            status_code=401,
        )

    raw_user = data_map.get("user")
    if not raw_user:
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Missing user payload in Telegram initData.",
            status_code=401,
        )
    try:
        user_obj = json.loads(raw_user)
    except ValueError as exc:
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Malformed user JSON in Telegram initData.",
            status_code=401,
        ) from exc

    if not isinstance(user_obj, dict) or not user_obj.get("id"):
        raise AppError(
            code="TELEGRAM_INITDATA_INVALID",
            message="Missing user id in Telegram initData.",
            status_code=401,
        )

    return {
        "telegram_id": str(user_obj["id"]),
        "first_name": str(user_obj.get("first_name") or ""),
        "last_name": str(user_obj.get("last_name") or ""),
        "username": user_obj.get("username"),
        "language_code": user_obj.get("language_code"),
    }


async def verify_google_id_token(id_token: str) -> dict[str, Any]:
    """Verify a Google OAuth ID token.

    Supports:
    - Mock token format `mock-google:<sub_id>:<email>:<name>` in dev/test mode.
    - Production verification via Google's `tokeninfo` endpoint.
    """
    settings = get_settings()

    if id_token.startswith("mock-google:") and (
        settings.APP_ENV == "test" or "PYTEST_CURRENT_TEST" in os.environ
    ):
        parts = id_token.split(":", 3)
        if len(parts) < 3:
            raise AppError(code="GOOGLE_AUTH_INVALID", message="Malformed mock Google token.", status_code=401)
        sub = parts[1]
        email = parts[2]
        name = parts[3] if len(parts) > 3 else email.split("@")[0]
        return {"sub": sub, "email": email, "name": name, "email_verified": True}

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": id_token},
            )
    except httpx.HTTPError as exc:
        logger.warning("Google tokeninfo request failed", extra={"error_type": type(exc).__name__})
        raise AppError(
            code="GOOGLE_AUTH_UNAVAILABLE",
            message="Unable to verify Google ID token at this time.",
            status_code=503,
        ) from exc

    if resp.status_code != 200:
        raise AppError(code="GOOGLE_AUTH_INVALID", message="Invalid Google ID token.", status_code=401)

    try:
        data = resp.json()
    except ValueError as exc:
        raise AppError(code="GOOGLE_AUTH_INVALID", message="Invalid Google ID token response.", status_code=401) from exc

    if not isinstance(data, dict) or not data.get("sub"):
        raise AppError(code="GOOGLE_AUTH_INVALID", message="Invalid Google ID token payload.", status_code=401)

    audience_unchecked = settings.GOOGLE_CLIENT_ID == "mock-google-client-id" and settings.APP_ENV != "production"
    if not audience_unchecked and data.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise AppError(code="GOOGLE_AUTH_AUDIENCE_MISMATCH", message="Google token audience mismatch.", status_code=401)

    return {
        "sub": data["sub"],
        "email": data.get("email"),
        "name": data.get("name") or data.get("given_name") or "",
        "email_verified": str(data.get("email_verified", "false")).lower() == "true",
    }


class SMSAdapter:
    """SMS OTP dispatcher with Eskiz.uz production adapter and dev/test mock mode."""

    async def send_otp(self, phone: str, code: str) -> bool:
        settings = get_settings()
        if settings.OTP_MOCK_MODE or not settings.ESKIZ_EMAIL:
            logger.info("SMS OTP dispatched (mock mode)", extra={"phone_tail": phone[-4:] if phone else ""})
            return True

        # Production Eskiz.uz SMS gateway flow
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                auth_resp = await client.post(
                    "https://notify.eskiz.uz/api/auth/login",
                    data={"email": settings.ESKIZ_EMAIL, "password": settings.ESKIZ_PASSWORD},
                )
                auth_resp.raise_for_status()
                token = auth_resp.json()["data"]["token"]
                sms_resp = await client.post(
                    "https://notify.eskiz.uz/api/message/sms/send",
                    headers={"Authorization": f"Bearer {token}"},
                    data={
                        "mobile_phone": phone.lstrip("+"),
                        "message": f"doycha tasdiqlash kodi: {code}",
                        "from": "4546",
                    },
                )
                sms_resp.raise_for_status()
                return True
        except Exception as exc:
            logger.error("Eskiz SMS dispatch failed", extra={"phone_tail": phone[-4:] if phone else "", "error": str(exc)})
            return False


sms_adapter = SMSAdapter()
