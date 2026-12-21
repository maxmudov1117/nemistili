"""Real Telegram Bot deep-link login session store & background getUpdates poller."""

from __future__ import annotations

import asyncio
import hashlib
import os
import secrets
import sys
import time
import uuid
from contextlib import asynccontextmanager
from datetime import date
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_session_factory
from app.core.errors import AppError
from app.core.logging import configure_logging, get_logger
from app.modules.identity.schemas import TokenPairResponse
from app.modules.identity.service import IdentityService

logger = get_logger("sprachwerk.identity.telegram_poller")

TELEGRAM_LOGIN_TTL_SECONDS = 300
ADMIN_INVITE_TTL_SECONDS = 600  # 10 minutes single-use admin invite token
TELEGRAM_CODE_MAX_ATTEMPTS = 5
TELEGRAM_CODE_LOCKOUT_SECONDS = 900  # 15 minutes lockout after 5 failed attempts
TELEGRAM_ADMIN_ACTOR_UUID = uuid.UUID("00000000-0000-0000-0000-000000000001")
TELEGRAM_CONFIRMATION_MESSAGE = (
    "doycha hisobingiz tasdiqlandi! Brauzerga qaytishingiz mumkin."
)

# In-memory TTL store keyed by 24-char login_token
_telegram_login_sessions: dict[str, dict[str, Any]] = {}

# In-memory TTL store keyed by 6-digit one-time login code
_telegram_login_codes: dict[str, dict[str, Any]] = {}

# In-memory TTL store keyed by SHA-256 hash of single-use admin bot invite token
_admin_invite_tokens: dict[str, dict[str, Any]] = {}

# Brute-force failure tracking keyed by ip:<ip> or session:<key>
_telegram_code_failures: dict[str, dict[str, Any]] = {}


def _purge_expired_sessions() -> None:
    now = time.monotonic()
    expired_keys = [
        token
        for token, entry in _telegram_login_sessions.items()
        if now > entry["expires_at"]
    ]
    for key in expired_keys:
        _telegram_login_sessions.pop(key, None)

    expired_codes = [
        code
        for code, entry in _telegram_login_codes.items()
        if now > entry["expires_at"]
    ]
    for code in expired_codes:
        _telegram_login_codes.pop(code, None)

    expired_invites = [
        h
        for h, entry in _admin_invite_tokens.items()
        if now > entry["expires_at"]
    ]
    for h in expired_invites:
        _admin_invite_tokens.pop(h, None)

    expired_failures = [
        k
        for k, entry in _telegram_code_failures.items()
        if now > entry.get("window_expires_at", 0.0) and now > entry.get("locked_until", 0.0)
    ]
    for k in expired_failures:
        _telegram_code_failures.pop(k, None)


def create_admin_invite_token(created_by_user_id: str) -> tuple[str, int, str, str]:
    """Create a 10-minute single-use cryptographic invite token for linking Admin Telegram chat."""
    _purge_expired_sessions()
    raw_token = secrets.token_urlsafe(24)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    prefix = raw_token[:6]
    now = time.monotonic()
    _admin_invite_tokens[token_hash] = {
        "created_by_user_id": str(created_by_user_id),
        "token_prefix": prefix,
        "token_hash_prefix": token_hash[:16],
        "created_at": now,
        "expires_at": now + ADMIN_INVITE_TTL_SECONDS,
    }
    return raw_token, ADMIN_INVITE_TTL_SECONDS, prefix, token_hash[:16]


def consume_admin_invite_token(raw_token: str) -> dict[str, Any] | None:
    """Validate and immediately revoke a single-use admin bot invite token."""
    _purge_expired_sessions()
    cleaned = (raw_token or "").strip()
    if not cleaned:
        return None
    token_hash = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()
    entry = _admin_invite_tokens.pop(token_hash, None)
    if not entry or time.monotonic() > entry["expires_at"]:
        return None
    return entry


def check_telegram_code_lockout(ip_address: str, session_key: str | None = None) -> None:
    """Raise 429 TOO_MANY_ATTEMPTS if IP or session is locked out due to repeated failed codes."""
    _purge_expired_sessions()
    now = time.monotonic()
    keys = [f"ip:{ip_address or 'unknown'}"]
    if session_key:
        keys.append(f"session:{session_key}")
    for key in keys:
        entry = _telegram_code_failures.get(key)
        if not entry:
            continue
        if now < entry.get("locked_until", 0.0) or entry.get("attempts", 0) >= TELEGRAM_CODE_MAX_ATTEMPTS:
            raise AppError(
                code="TOO_MANY_ATTEMPTS",
                message="Juda ko'p noto'g'ri urinish. Iltimos, birozdan keyin qayta urinib ko'ring.",
                status_code=429,
            )


def record_telegram_code_failure(ip_address: str, session_key: str | None = None) -> int:
    """Increment failed 6-digit code attempts for IP & session; lock out and revoke active codes at >=5."""
    _purge_expired_sessions()
    now = time.monotonic()
    keys = [f"ip:{ip_address or 'unknown'}"]
    if session_key:
        keys.append(f"session:{session_key}")

    max_attempts = 0
    for key in keys:
        entry = _telegram_code_failures.get(key)
        if not entry or now > entry.get("window_expires_at", 0.0):
            entry = {
                "attempts": 0,
                "window_expires_at": now + TELEGRAM_CODE_LOCKOUT_SECONDS,
                "locked_until": 0.0,
            }
        entry["attempts"] += 1
        if entry["attempts"] >= TELEGRAM_CODE_MAX_ATTEMPTS:
            entry["locked_until"] = now + TELEGRAM_CODE_LOCKOUT_SECONDS
        _telegram_code_failures[key] = entry
        max_attempts = max(max_attempts, entry["attempts"])

    if max_attempts >= TELEGRAM_CODE_MAX_ATTEMPTS and session_key:
        # Only revoke active codes bound to this specific session/chat (never clear global codes)
        to_remove = [
            c
            for c, code_entry in _telegram_login_codes.items()
            if code_entry.get("chat_id") == session_key or code_entry.get("telegram_id") == session_key
        ]
        for c in to_remove:
            _telegram_login_codes.pop(c, None)

    return max_attempts


def reset_telegram_code_failures(ip_address: str, session_key: str | None = None) -> None:
    _telegram_code_failures.pop(f"ip:{ip_address or 'unknown'}", None)
    if session_key:
        _telegram_code_failures.pop(f"session:{session_key}", None)


def create_telegram_login_code(
    telegram_id: str,
    first_name: str = "",
    last_name: str = "",
    username: str | None = None,
    chat_id: str | int | None = None,
) -> str:
    """Generate a CSPRNG single-use 6-digit login code valid for 5 minutes, bound to chat_id/telegram_id."""
    _purge_expired_sessions()
    # Invalidate previous unused codes for this same Telegram user
    old_codes = [
        c for c, entry in _telegram_login_codes.items() if entry["telegram_id"] == str(telegram_id)
    ]
    for c in old_codes:
        _telegram_login_codes.pop(c, None)

    code = f"{secrets.randbelow(900000) + 100000}"
    while code in _telegram_login_codes:
        code = f"{secrets.randbelow(900000) + 100000}"

    now = time.monotonic()
    _telegram_login_codes[code] = {
        "telegram_id": str(telegram_id),
        "chat_id": str(chat_id if chat_id is not None else telegram_id),
        "first_name": first_name,
        "last_name": last_name,
        "username": username,
        "created_at": now,
        "expires_at": now + TELEGRAM_LOGIN_TTL_SECONDS,
    }
    return code


def consume_telegram_login_code(raw_code: str) -> dict[str, Any] | None:
    """Validate and consume a 6-digit Telegram login code (single-use)."""
    _purge_expired_sessions()
    cleaned = "".join(ch for ch in (raw_code or "") if ch.isdigit())
    if len(cleaned) != 6:
        return None
    entry = _telegram_login_codes.pop(cleaned, None)
    if not entry or time.monotonic() > entry["expires_at"]:
        return None
    return entry


def create_telegram_login_session(birth_year: int | None = None) -> tuple[str, int]:
    """Generate a secure 24-character login_token with a 5-minute TTL."""
    _purge_expired_sessions()
    token = secrets.token_hex(12)  # 24 hex chars, strictly Telegram deep-link safe
    now = time.monotonic()
    _telegram_login_sessions[token] = {
        "status": "pending",
        "created_at": now,
        "expires_at": now + TELEGRAM_LOGIN_TTL_SECONDS,
        "birth_year": birth_year,
        "access_token": None,
        "refresh_token": None,
        "user": None,
    }
    return token, TELEGRAM_LOGIN_TTL_SECONDS


def get_telegram_login_status(login_token: str) -> dict[str, Any]:
    """Return pending | expired | confirmed (+ tokens & user) for a login_token."""
    entry = _telegram_login_sessions.get(login_token)
    if not entry:
        return {"status": "expired"}

    if time.monotonic() > entry["expires_at"]:
        _telegram_login_sessions.pop(login_token, None)
        return {"status": "expired"}

    if entry["status"] == "confirmed":
        return {
            "status": "confirmed",
            "access_token": entry["access_token"],
            "refresh_token": entry["refresh_token"],
            "user": entry["user"],
        }

    return {"status": "pending"}


def complete_telegram_login_session(
    login_token: str,
    token_pair: TokenPairResponse,
) -> bool:
    """Store issued JWT tokens and user profile for a pending login_token."""
    entry = _telegram_login_sessions.get(login_token)
    if not entry or time.monotonic() > entry["expires_at"]:
        _telegram_login_sessions.pop(login_token, None)
        return False

    entry["status"] = "confirmed"
    entry["access_token"] = token_pair.access_token
    entry["refresh_token"] = token_pair.refresh_token
    entry["user"] = token_pair.user.model_dump(mode="json")
    return True


def clear_telegram_login_sessions() -> None:
    """Clear in-memory Telegram login sessions, codes, invites, and lockout counters (used by tests)."""
    _telegram_login_sessions.clear()
    _telegram_login_codes.clear()
    _admin_invite_tokens.clear()
    _telegram_code_failures.clear()


def should_start_telegram_poller() -> bool:
    """Only start the Telegram poller when enabled, a real bot token is configured, and not in pytest."""
    settings = get_settings()
    if not settings.TELEGRAM_POLLER_ENABLED:
        return False
    if settings.APP_ENV == "test":
        return False
    if "pytest" in sys.modules or "PYTEST_CURRENT_TEST" in os.environ:
        return False
    token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    if not token or token.startswith("mock-") or token == "your-telegram-bot-token":
        return False
    return True


@asynccontextmanager
async def _resolve_session(db_session: AsyncSession | None):
    if db_session is not None:
        yield db_session, False
    else:
        session_factory = get_session_factory()
        async with session_factory() as session:
            yield session, True


async def _get_saved_admin_chat_id(session: AsyncSession) -> str:
    from app.modules.admin_cms.service import AdminCMSService

    settings = get_settings()
    saved = await AdminCMSService(session).get_system_setting("admin_telegram_chat_id", "")
    return (saved or settings.ADMIN_TELEGRAM_CHAT_ID or "").strip()


async def _send_tg_message(
    http_client: httpx.AsyncClient,
    bot_token: str,
    chat_id: int | str,
    text: str,
    reply_markup: dict[str, Any] | None = None,
) -> None:
    payload: dict[str, Any] = {"chat_id": chat_id, "text": text}
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    try:
        await http_client.post(
            f"https://api.telegram.org/bot{bot_token}/sendMessage",
            json=payload,
            timeout=10.0,
        )
    except Exception as exc:
        logger.warning("Telegram sendMessage failed", extra={"error": str(exc)})


async def configure_telegram_menu_button(
    bot_token: str,
    miniapp_url: str,
    button_text: str = "doycha",
) -> dict[str, Any]:
    """Configure Telegram Bot chat menu button to open the Mini App."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            f"https://api.telegram.org/bot{bot_token}/setChatMenuButton",
            json={
                "menu_button": {
                    "type": "web_app",
                    "text": button_text,
                    "web_app": {"url": miniapp_url},
                }
            },
        )
        return resp.json()


async def configure_telegram_webhook(
    bot_token: str,
    webhook_url: str,
    secret_token: str,
) -> dict[str, Any]:
    """Configure Telegram Bot webhook with mandatory secret_token header validation."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            f"https://api.telegram.org/bot{bot_token}/setWebhook",
            json={
                "url": webhook_url,
                "secret_token": secret_token,
                "allowed_updates": ["message", "callback_query"],
            },
        )
        return resp.json()


async def _handle_callback_query(
    callback_query: dict[str, Any],
    bot_token: str,
    http_client: httpx.AsyncClient,
    db_session: AsyncSession | None = None,
) -> bool:
    cb_id = callback_query.get("id")
    data = (callback_query.get("data") or "").strip()
    message = callback_query.get("message") or {}
    chat_id = (message.get("chat") or {}).get("id") or (callback_query.get("from") or {}).get("id")
    message_id = message.get("message_id")

    if not data or not chat_id:
        return False

    if not (data.startswith("approve_rcpt:") or data.startswith("reject_rcpt:")):
        return False

    action, raw_id = data.split(":", 1)
    try:
        receipt_id = uuid.UUID(raw_id.strip())
    except ValueError:
        return False

    async with _resolve_session(db_session) as (session, _owned):
        saved_admin = await _get_saved_admin_chat_id(session)
        if not saved_admin or str(chat_id) != saved_admin:
            if cb_id:
                try:
                    await http_client.post(
                        f"https://api.telegram.org/bot{bot_token}/answerCallbackQuery",
                        json={"callback_query_id": cb_id, "text": "Ruxsat yo'q.", "show_alert": True},
                        timeout=10.0,
                    )
                except Exception:
                    pass
            return False

        from app.modules.admin_cms.service import AdminCMSService
        from app.modules.billing.service import BillingService

        billing = BillingService(session)
        admin_cms = AdminCMSService(session)
        actor_user = await IdentityService(session).get_user_by_telegram_id(str(chat_id))
        actor_uid = actor_user.id if actor_user else TELEGRAM_ADMIN_ACTOR_UUID
        try:
            if action == "approve_rcpt":
                res = await billing.approve_manual_receipt(
                    receipt_id,
                    reviewer_id=actor_user.id if actor_user else None,
                    admin_note="Telegram orqali tasdiqlandi",
                )
                await admin_cms.record_audit(
                    actor_user_id=actor_uid,
                    action="billing.receipt.approve",
                    target_type="manual_receipt",
                    target_id=str(receipt_id),
                    details={
                        "via": "telegram_bot",
                        "amount_tiyin": res.amount_tiyin,
                        "payment_reference_code": res.payment_reference_code,
                    },
                )
                status_badge = "✅ Tasdiqlandi"
            else:
                res = await billing.reject_manual_receipt(
                    receipt_id,
                    reviewer_id=actor_user.id if actor_user else None,
                    admin_note="Telegram orqali rad etildi",
                )
                await admin_cms.record_audit(
                    actor_user_id=actor_uid,
                    action="billing.receipt.reject",
                    target_type="manual_receipt",
                    target_id=str(receipt_id),
                    details={
                        "via": "telegram_bot",
                        "payment_reference_code": res.payment_reference_code,
                    },
                )
                status_badge = "❌ Rad etildi"
            await session.commit()
        except Exception as exc:
            status_badge = f"⚠️ Xatolik: {str(exc)[:120]}"

    if cb_id:
        try:
            await http_client.post(
                f"https://api.telegram.org/bot{bot_token}/answerCallbackQuery",
                json={"callback_query_id": cb_id, "text": status_badge},
                timeout=10.0,
            )
        except Exception as exc:
            logger.warning("answerCallbackQuery failed", extra={"error": str(exc)})

    if message_id is not None:
        has_caption = message.get("caption") is not None or bool(message.get("photo")) or bool(message.get("document"))
        try:
            if has_caption:
                new_caption = f"{message.get('caption') or ''}\n\n{status_badge}".strip()
                await http_client.post(
                    f"https://api.telegram.org/bot{bot_token}/editMessageCaption",
                    json={
                        "chat_id": chat_id,
                        "message_id": message_id,
                        "caption": new_caption,
                        "reply_markup": {"inline_keyboard": []},
                    },
                    timeout=10.0,
                )
            else:
                new_text = f"{message.get('text') or ''}\n\n{status_badge}".strip()
                await http_client.post(
                    f"https://api.telegram.org/bot{bot_token}/editMessageText",
                    json={
                        "chat_id": chat_id,
                        "message_id": message_id,
                        "text": new_text,
                        "reply_markup": {"inline_keyboard": []},
                    },
                    timeout=10.0,
                )
        except Exception as exc:
            logger.warning("editMessage failed", extra={"error": str(exc)})

    return True


async def process_telegram_update(
    update: dict[str, Any],
    bot_token: str,
    http_client: httpx.AsyncClient,
    db_session: AsyncSession | None = None,
) -> bool:
    """Process a single Telegram Bot update (deep-link login, /admin, /stats, inline receipt callbacks)."""
    callback_query = update.get("callback_query")
    if callback_query:
        return await _handle_callback_query(callback_query, bot_token, http_client, db_session=db_session)

    message = update.get("message") or {}
    text = (message.get("text") or "").strip()
    if not text:
        return False

    from_user = message.get("from") or {}
    tg_user_id = from_user.get("id")
    chat_id = (message.get("chat") or {}).get("id") or tg_user_id

    # ── 1. /admin <one-time invite token> ────────────────────────────────
    if text.startswith("/admin"):
        parts = text.split(maxsplit=1)
        invite_token = parts[1].strip() if len(parts) > 1 else ""
        invite_entry = consume_admin_invite_token(invite_token)
        if invite_entry:
            async with _resolve_session(db_session) as (session, _owned):
                from app.modules.admin_cms.service import AdminCMSService

                admin_cms = AdminCMSService(session)
                await admin_cms.set_system_setting("admin_telegram_chat_id", str(chat_id), enabled=True)
                try:
                    actor_uid = uuid.UUID(invite_entry["created_by_user_id"])
                except Exception:
                    actor_uid = TELEGRAM_ADMIN_ACTOR_UUID
                await admin_cms.record_audit(
                    actor_user_id=actor_uid,
                    action="admin.telegram_invite.redeem",
                    target_type="telegram_admin_invite",
                    target_id=invite_entry.get("token_hash_prefix", "unknown"),
                    details={"token_prefix": invite_entry.get("token_prefix", ""), "linked_chat_id": str(chat_id)},
                )
                await session.commit()
            await _send_tg_message(
                http_client,
                bot_token,
                chat_id,
                "Admin tasdiqlandi! Barcha to'lov cheklari va B2B so'rovlar shu yerga keladi. /stats buyrug'i bilan statistikani ko'ring.",
            )
            return True
        await _send_tg_message(http_client, bot_token, chat_id, "Taklif tokeni noto'g'ri yoki muddati tugagan.")
        return False

    # ── 2. /stats (Admin only) ───────────────────────────────────────────
    if text.startswith("/stats"):
        async with _resolve_session(db_session) as (session, _owned):
            saved_admin = await _get_saved_admin_chat_id(session)
            if not saved_admin or str(chat_id) != saved_admin:
                await _send_tg_message(http_client, bot_token, chat_id, "Ruxsat yo'q.")
                return False

            from app.modules.billing.service import BillingService

            user_stats = await IdentityService(session).get_user_stats()
            billing_stats = await BillingService(session).get_revenue_and_subscription_stats()

        summary_msg = (
            f"📊 doycha Statistika\n"
            f"👥 Jami foydalanuvchilar: {user_stats['total_users']}\n"
            f"🆕 Bugungi ro'yxatdan o'tganlar: {user_stats['new_users_today']}\n"
            f"⏳ Kutilayotgan cheklar: {billing_stats['pending_receipts']}\n"
            f"💰 Bugungi tushum: {billing_stats['daily_revenue_uzs']:,} UZS\n"
            f"📈 Oylik tushum (30 kun): {billing_stats['monthly_revenue_uzs']:,} UZS"
        )
        await _send_tg_message(http_client, bot_token, chat_id, summary_msg)
        return True

    # ── 3. /start (welcome + Mini App) vs /start code | /code (Web OTP) ──
    if not (text.startswith("/start") or text.startswith("/code")):
        return False

    if not tg_user_id:
        return False

    parts = text.split(maxsplit=1)
    start_arg = parts[1].strip().lower() if len(parts) > 1 else ""
    wants_web_code = text.startswith("/code") or start_arg.startswith("code") or start_arg.startswith("login_")

    settings = get_settings()
    miniapp_url = (settings.TELEGRAM_MINIAPP_URL or "").strip()
    reply_markup: dict[str, Any] | None = None
    if miniapp_url.startswith("https://"):
        reply_markup = {
            "inline_keyboard": [
                [{"text": "doycha'ni ochish", "web_app": {"url": miniapp_url}}]
            ]
        }

    if not wants_web_code:
        welcome_msg = (
            "Assalomu alaykum! 👋\n\n"
            "doycha — AI bilan nemis tili (Goethe / telc A1–C1).\n"
            "Pastdagi tugmani bosib ilovani oching — jonli gaplashish, Mock imtihonlar va haftalik reja shu yerda!\n\n"
            "Sayt (brauzer) orqali kirish kodi kerak bo‘lsa: /code"
        )
        await _send_tg_message(http_client, bot_token, chat_id, welcome_msg, reply_markup=reply_markup)
        return True

    first_name = from_user.get("first_name") or ""
    last_name = from_user.get("last_name") or ""
    username = from_user.get("username")

    code = create_telegram_login_code(
        telegram_id=str(tg_user_id),
        first_name=first_name,
        last_name=last_name,
        username=username,
        chat_id=chat_id,
    )
    code_msg = (
        f"🔐 doycha kirish kodi: {code}\n\n"
        f"Ushbu 6 xonali kodni saytdagi «Telegram orqali tasdiqlash» oynasiga kiriting.\n"
        f"Kod 5 daqiqa amal qiladi."
    )
    await _send_tg_message(http_client, bot_token, chat_id, code_msg, reply_markup=reply_markup)
    return True


async def telegram_polling_loop() -> None:
    """Long-poll Telegram getUpdates every ~2s to process messages and inline callback queries."""
    settings = get_settings()
    bot_token = settings.TELEGRAM_BOT_TOKEN.strip()
    offset: int | None = None

    logger.info("Telegram bot login poller started", extra={"bot_username": settings.TELEGRAM_BOT_USERNAME})

    async with httpx.AsyncClient(timeout=20.0) as client:
        while True:
            try:
                params: dict[str, Any] = {
                    "timeout": 2,
                    "allowed_updates": '["message","callback_query"]',
                }
                if offset is not None:
                    params["offset"] = offset

                resp = await client.get(
                    f"https://api.telegram.org/bot{bot_token}/getUpdates",
                    params=params,
                )
                if resp.status_code == 200:
                    payload = resp.json()
                    if payload.get("ok"):
                        for update in payload.get("result", []):
                            update_id = update.get("update_id")
                            if isinstance(update_id, int):
                                offset = max(offset or 0, update_id + 1)
                            try:
                                await process_telegram_update(update, bot_token, client)
                            except Exception as exc:
                                logger.error(
                                    "Error processing Telegram update",
                                    extra={"error": str(exc)},
                                )
                else:
                    logger.warning(
                        "Telegram getUpdates returned non-200",
                        extra={"status_code": resp.status_code},
                    )
            except asyncio.CancelledError:
                logger.info("Telegram bot login poller stopped")
                raise
            except Exception as exc:
                logger.warning("Telegram polling error", extra={"error": str(exc)})

            await asyncio.sleep(2.0)


async def run_standalone_poller() -> None:
    """Dedicated worker entrypoint: `python -m app.modules.identity.telegram_poller`."""
    configure_logging()
    settings = get_settings()
    token = (settings.TELEGRAM_BOT_TOKEN or "").strip()
    if not token or token.startswith("mock-") or token == "your-telegram-bot-token":
        logger.error("TELEGRAM_BOT_TOKEN is not configured; standalone poller exiting.")
        return
    await telegram_polling_loop()


if __name__ == "__main__":
    asyncio.run(run_standalone_poller())
