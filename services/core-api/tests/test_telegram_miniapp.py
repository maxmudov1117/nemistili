"""Tests for Telegram Mini App Auth (initData HMAC-SHA256), Account Linking, Webhook Secret & STT."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

import httpx
import pytest

from app.core.config import get_settings


def _build_signed_init_data(
    *,
    bot_token: str,
    user: dict,
    auth_date: int | None = None,
    extra: dict[str, str] | None = None,
) -> str:
    params: dict[str, str] = {
        "auth_date": str(auth_date if auth_date is not None else int(time.time())),
        "user": json.dumps(user, separators=(",", ":")),
    }
    if extra:
        params.update(extra)

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(params.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    signature = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    params["hash"] = signature
    return urlencode(params)


@pytest.mark.asyncio
async def test_miniapp_auth_valid_tampered_expired_and_no_duplicates(client: httpx.AsyncClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123456:TEST_BOT_TOKEN_SECRET")
    monkeypatch.setattr(settings, "TELEGRAM_INITDATA_MAX_AGE_SECONDS", 600)

    user_payload = {"id": 99887766, "first_name": "Bekmurod", "last_name": "M", "username": "bek_tma"}
    valid_init_data = _build_signed_init_data(
        bot_token="123456:TEST_BOT_TOKEN_SECRET",
        user=user_payload,
    )

    # 1. Valid initData creates user and returns tokens
    r1 = await client.post("/v1/auth/telegram/miniapp", json={"init_data": valid_init_data})
    assert r1.status_code == 200, r1.text
    data1 = r1.json()
    assert data1["access_token"]
    assert data1["user"]["telegram_id"] == "99887766"
    assert data1["user"]["telegram_username"] == "bek_tma"

    # 2. Same Telegram user logs in again -> same user_id (no duplicate)
    r2 = await client.post("/v1/auth/telegram/miniapp", json={"init_data": valid_init_data})
    assert r2.status_code == 200
    assert r2.json()["user"]["id"] == data1["user"]["id"]

    # 3. Tampered hash -> 401
    tampered = valid_init_data.replace("Bekmurod", "Hacker")
    r_bad = await client.post("/v1/auth/telegram/miniapp", json={"init_data": tampered})
    assert r_bad.status_code == 401
    assert r_bad.json()["code"] == "TELEGRAM_INITDATA_INVALID"

    # 4. Expired auth_date -> 401
    old_init_data = _build_signed_init_data(
        bot_token="123456:TEST_BOT_TOKEN_SECRET",
        user=user_payload,
        auth_date=int(time.time()) - 3600,
    )
    r_exp = await client.post("/v1/auth/telegram/miniapp", json={"init_data": old_init_data})
    assert r_exp.status_code == 401
    assert r_exp.json()["code"] == "TELEGRAM_INITDATA_EXPIRED"


@pytest.mark.asyncio
async def test_web_account_safe_linking_and_conflict(client: httpx.AsyncClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123456:TEST_BOT_TOKEN_SECRET")

    # Create a web user via mock Google OAuth
    g1 = await client.post(
        "/v1/auth/google",
        json={"id_token": "mock-google:web-sub-1:webuser1@example.com:Web User 1"},
    )
    assert g1.status_code == 200
    web1_token = g1.json()["access_token"]
    web1_id = g1.json()["user"]["id"]

    # Request single-use link code on web
    lc = await client.post(
        "/v1/auth/telegram/link-code",
        headers={"Authorization": f"Bearer {web1_token}"},
    )
    assert lc.status_code == 200
    code = lc.json()["code"]
    assert len(code) == 6

    # Link Telegram Mini App user to web1 using link_code
    init_data = _build_signed_init_data(
        bot_token="123456:TEST_BOT_TOKEN_SECRET",
        user={"id": 44556677, "first_name": "Ali", "username": "ali_uz"},
    )
    linked = await client.post(
        "/v1/auth/telegram/miniapp",
        json={"init_data": init_data, "link_code": code},
    )
    assert linked.status_code == 200, linked.text
    assert linked.json()["user"]["id"] == web1_id
    assert linked.json()["user"]["telegram_id"] == "44556677"

    # Reusing the same link code must fail (single-use)
    reuse = await client.post(
        "/v1/auth/telegram/miniapp",
        json={"init_data": init_data, "link_code": code},
    )
    assert reuse.status_code == 400
    assert reuse.json()["code"] == "INVALID_LINK_CODE"

    # Second web user trying to claim already-linked telegram_id -> 409 conflict
    g2 = await client.post(
        "/v1/auth/google",
        json={"id_token": "mock-google:web-sub-2:webuser2@example.com:Web User 2"},
    )
    assert g2.status_code == 200
    web2_token = g2.json()["access_token"]
    conflict = await client.post(
        "/v1/auth/telegram/miniapp/link",
        json={"init_data": init_data},
        headers={"Authorization": f"Bearer {web2_token}"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "TELEGRAM_ALREADY_LINKED"


@pytest.mark.asyncio
async def test_telegram_webhook_secret_and_start_miniapp_button(client: httpx.AsyncClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123456:TEST_BOT_TOKEN_SECRET")
    monkeypatch.setattr(settings, "TELEGRAM_WEBHOOK_SECRET_TOKEN", "super-secret-webhook-token-32bytes")
    monkeypatch.setattr(settings, "TELEGRAM_MINIAPP_URL", "https://doycha.uz")

    # Missing secret -> 403
    r_missing = await client.post("/v1/telegram/webhook", json={"update_id": 1})
    assert r_missing.status_code == 403

    # Wrong secret -> 403
    r_wrong = await client.post(
        "/v1/telegram/webhook",
        json={"update_id": 1},
        headers={"X-Telegram-Bot-Api-Secret-Token": "wrong-secret"},
    )
    assert r_wrong.status_code == 403

    sent_payloads: list[dict] = []
    real_post = httpx.AsyncClient.post

    async def fake_post(self, url, **kwargs):
        if str(url).startswith("https://api.telegram.org/"):
            sent_payloads.append({"url": str(url), "json": kwargs.get("json")})
            return httpx.Response(200, json={"ok": True, "result": {}})
        return await real_post(self, url, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    # Valid secret + /start message sends inline web_app button
    r_ok = await client.post(
        "/v1/telegram/webhook",
        json={
            "update_id": 2,
            "message": {
                "chat": {"id": 777000},
                "from": {"id": 777000, "first_name": "Test", "username": "testuser"},
                "text": "/start",
            },
        },
        headers={"X-Telegram-Bot-Api-Secret-Token": "super-secret-webhook-token-32bytes"},
    )
    assert r_ok.status_code == 200
    assert r_ok.json() == {"ok": True}
    assert sent_payloads
    msg_json = sent_payloads[0]["json"]
    assert "doycha kirish kodi:" not in msg_json["text"].lower()
    assert msg_json["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"] == "https://doycha.uz"

    # /code sends 6-digit web login code
    r_code = await client.post(
        "/v1/telegram/webhook",
        json={
            "update_id": 3,
            "message": {
                "chat": {"id": 777000},
                "from": {"id": 777000, "first_name": "Test", "username": "testuser"},
                "text": "/code",
            },
        },
        headers={"X-Telegram-Bot-Api-Secret-Token": "super-secret-webhook-token-32bytes"},
    )
    assert r_code.status_code == 200
    assert len(sent_payloads) >= 2
    assert "doycha kirish kodi:" in sent_payloads[1]["json"]["text"].lower()


@pytest.mark.asyncio
async def test_practice_stt_validation_and_transcription(client: httpx.AsyncClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")

    # Auth user
    g = await client.post(
        "/v1/auth/google",
        json={"id_token": "mock-google:stt-sub-1:stt@example.com:STT User"},
    )
    assert g.status_code == 200
    token = g.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Empty audio -> 400
    r_empty = await client.post(
        "/v1/practice/stt",
        files={"audio": ("empty.webm", b"", "audio/webm")},
        headers=headers,
    )
    assert r_empty.status_code == 400
    assert r_empty.json()["code"] == "STT_EMPTY_AUDIO"

    # Unsupported MIME -> 400
    r_mime = await client.post(
        "/v1/practice/stt",
        files={"audio": ("bad.txt", b"hello world", "text/plain")},
        headers=headers,
    )
    assert r_mime.status_code == 400
    assert r_mime.json()["code"] == "STT_UNSUPPORTED_FORMAT"

    # Oversized audio -> 413
    r_big = await client.post(
        "/v1/practice/stt",
        files={"audio": ("big.webm", b"x" * (10 * 1024 * 1024 + 1), "audio/webm")},
        headers=headers,
    )
    assert r_big.status_code == 413

    # Valid audio -> mocked Gemini response -> 200
    real_post = httpx.AsyncClient.post

    async def fake_post(self, url, **kwargs):
        if str(url).startswith("https://generativelanguage.googleapis.com/"):
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": "Guten Tag, ich möchte einen Kaffee bestellen."}]}}
                    ],
                    "usageMetadata": {"promptTokenCount": 120, "candidatesTokenCount": 12},
                },
            )
        return await real_post(self, url, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    r_valid = await client.post(
        "/v1/practice/stt",
        files={"audio": ("sample.mp4", b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 512, "audio/mp4")},
        data={"language": "de"},
        headers=headers,
    )
    assert r_valid.status_code == 200, r_valid.text
    assert r_valid.json()["transcript"] == "Guten Tag, ich möchte einen Kaffee bestellen."
    assert r_valid.json()["mime_type"] == "audio/mp4"
