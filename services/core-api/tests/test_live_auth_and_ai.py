"""Tests for real Google OAuth 2.0 code flow, Telegram Bot deep-link auth, and live Gemini Schreiben/Sprechen endpoints."""

from __future__ import annotations

import json
import uuid
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.modules.billing.service import BillingService
from app.modules.identity.telegram_poller import (
    TELEGRAM_CONFIRMATION_MESSAGE,
    clear_telegram_login_sessions,
    process_telegram_update,
)
from tests.conftest import create_user_and_token


class _MockResponse:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload
        self.text = json.dumps(payload)

    def json(self) -> dict:
        return self._payload


@pytest.mark.asyncio
async def test_google_oauth_authorize_redirect(client: AsyncClient):
    resp = await client.get("/v1/auth/google/login?birth_year=2007", follow_redirects=False)
    assert resp.status_code == 302
    location = resp.headers["location"]
    parsed = urlparse(location)
    assert parsed.scheme == "https"
    assert parsed.netloc == "accounts.google.com"
    assert parsed.path == "/o/oauth2/v2/auth"
    qs = parse_qs(parsed.query)
    assert qs["response_type"] == ["code"]
    assert qs["scope"] == ["openid email profile"]
    assert qs["access_type"] == ["offline"]
    assert qs["prompt"] == ["select_account"]
    assert "state" in qs
    assert "code_challenge" in qs and len(qs["code_challenge"][0]) >= 40
    assert qs["code_challenge_method"] == ["S256"]
    set_cookie = resp.headers.get("set-cookie", "")
    assert "sw_oauth_nonce=" in set_cookie
    assert "httponly" in set_cookie.lower()
    assert "samesite=lax" in set_cookie.lower()


@pytest.mark.asyncio
async def test_google_oauth_callback_error_and_success(client: AsyncClient, monkeypatch):
    # Error redirect
    err_resp = await client.get("/v1/auth/google/callback?error=access_denied", follow_redirects=False)
    assert err_resp.status_code == 302
    assert "error=access_denied" in err_resp.headers["location"]

    # First get valid state with birth_year
    init_resp = await client.get("/v1/auth/google/login?birth_year=2004", follow_redirects=False)
    state = parse_qs(urlparse(init_resp.headers["location"]).query)["state"][0]

    orig_post = httpx.AsyncClient.post
    orig_get = httpx.AsyncClient.get
    captured_token_data: dict = {}

    async def _fake_post(self, url, **kwargs):
        if str(url) == "https://oauth2.googleapis.com/token":
            captured_token_data.update(kwargs.get("data") or {})
            return _MockResponse(200, {"access_token": "ya29.fake-google-token", "token_type": "Bearer"})
        return await orig_post(self, url, **kwargs)

    async def _fake_get(self, url, **kwargs):
        if str(url) == "https://openidconnect.googleapis.com/v1/userinfo":
            return _MockResponse(
                200,
                {
                    "sub": "google-sub-real-42",
                    "email": "aziz.oauth@example.uz",
                    "email_verified": True,
                    "name": "Aziz OAuth",
                },
            )
        return await orig_get(self, url, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "post", _fake_post)
    monkeypatch.setattr(httpx.AsyncClient, "get", _fake_get)

    cb_resp = await client.get(
        f"/v1/auth/google/callback?code=4/fake-auth-code&state={state}",
        follow_redirects=False,
    )
    assert cb_resp.status_code == 302
    assert captured_token_data.get("code_verifier") and len(captured_token_data["code_verifier"]) >= 43
    qs = parse_qs(urlparse(cb_resp.headers["location"]).query)
    assert qs["provider"] == ["google"]
    access_token = qs["access_token"][0]
    assert qs["refresh_token"][0]

    # Verify issued JWT actually authenticates /v1/auth/me
    me = await client.get("/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "aziz.oauth@example.uz"
    assert me.json()["full_name"] == "Aziz OAuth"


@pytest.mark.asyncio
async def test_telegram_deeplink_init_poll_and_confirm(
    client: AsyncClient,
    db_session: AsyncSession,
):
    clear_telegram_login_sessions()

    init = await client.post("/v1/auth/telegram/init")
    assert init.status_code == 200
    data = init.json()
    token = data["login_token"]
    assert len(token) == 24
    assert data["expires_in"] == 300
    assert data["bot_url"] == f"https://t.me/{data['bot_username']}?start=login_{token}"

    # Pending before user taps Start
    pending = await client.get(f"/v1/auth/telegram/status/{token}")
    assert pending.status_code == 200
    assert pending.json() == {"status": "pending"}

    # Unknown token -> expired
    unknown = await client.get("/v1/auth/telegram/status/nonexistenttoken12345678")
    assert unknown.status_code == 200
    assert unknown.json() == {"status": "expired"}

    # Simulate Telegram bot receiving /start code (plain /start now opens Mini App)
    sent_messages: list[dict] = []

    class _FakeHttp:
        async def post(self, url, json=None, timeout=None):
            sent_messages.append({"url": url, "json": json})
            return _MockResponse(200, {"ok": True})

    update = {
        "update_id": 1001,
        "message": {
            "text": "/start code",
            "chat": {"id": 99887766},
            "from": {
                "id": 99887766,
                "first_name": "Nodira",
                "last_name": "Karimova",
                "username": "nodira_de",
            },
        },
    }
    sent_ok = await process_telegram_update(
        update=update,
        bot_token="test-bot-token",
        http_client=_FakeHttp(),  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert sent_ok is True
    assert len(sent_messages) == 1
    assert sent_messages[0]["json"]["chat_id"] == 99887766
    reply_text = sent_messages[0]["json"]["text"]
    import re
    m = re.search(r"\b(\d{6})\b", reply_text)
    assert m is not None, f"Expected 6-digit code in reply: {reply_text}"
    code = m.group(1)

    # Verify the 6-digit code via REST endpoint -> returns real JWT tokens
    verify_resp = await client.post("/v1/auth/telegram/verify-code", json={"code": code})
    assert verify_resp.status_code == 200
    c_data = verify_resp.json()
    assert c_data["user"]["telegram_id"] == "99887766"
    assert c_data["user"]["full_name"] == "Nodira Karimova"

    # Reusing the same 6-digit code must fail 400 (single-use)
    reuse_resp = await client.post("/v1/auth/telegram/verify-code", json={"code": code})
    assert reuse_resp.status_code == 400

    me = await client.get(
        "/v1/auth/me",
        headers={"Authorization": f"Bearer {c_data['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["telegram_id"] == "99887766"


@pytest.mark.asyncio
async def test_live_gemini_schreiben_sprechen_and_attempts_get(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch,
):
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "test-gemini-key")
    user_id, token = await create_user_and_token(db_session, phone="+998907771122", full_name="Live AI Tester")
    # Paid plan: this flow makes more AI requests than the free daily limit allows.
    billing = BillingService(db_session)
    await billing.assign_plan_to_user(uuid.UUID(user_id), (await billing.get_plan_by_code("standart")).id)
    await db_session.commit()
    auth_headers = {"Authorization": f"Bearer {token}"}

    schreiben_ai_json = {
        "estimatedBand": "B1.2",
        "scoreTotal": 78,
        "confidenceMargin": 4,
        "confidencePct": 91,
        "criteria": [
            {"id": "CR-01", "nameDe": "Aufgabenerfüllung", "score": 16, "maxScore": 20, "band": "B1", "comment": "Barcha bandlar yoritilgan."},
            {"id": "CR-02", "nameDe": "Kohärenz & Textaufbau", "score": 13, "maxScore": 16, "band": "B1", "comment": "Tuzilma yaxshi."},
            {"id": "CR-03", "nameDe": "Wortschatz", "score": 12, "maxScore": 16, "band": "B1", "comment": "Leksika mos."},
            {"id": "CR-04", "nameDe": "Strukturen (Grammatik)", "score": 12, "maxScore": 16, "band": "B1", "comment": "Weil ergash gapida fe'l o'rniga e'tibor bering."},
            {"id": "CR-05", "nameDe": "Orthografie & Interpunktion", "score": 13, "maxScore": 16, "band": "B1", "comment": "Imlo to'g'ri."},
            {"id": "CR-06", "nameDe": "Register & Kommunikative Gestaltung", "score": 12, "maxScore": 16, "band": "B1", "comment": "Ohang mos."},
        ],
        "evidence": [
            {
                "id": "EV-01",
                "tStart": 0,
                "tEnd": 10,
                "quoteDe": "weil ich hatte keine Zeit",
                "issueType": "grammar",
                "correctionDe": "weil ich keine Zeit hatte",
                "explanation": "Weil ergash gapida fe'l gap oxiriga o'tadi.",
            }
        ],
        "correctedTextDe": "Lieber Lukas, es tut mir leid, weil ich keine Zeit hatte.",
        "nextSteps": ["Weil/dass ergash gaplarida fe'l o'rnini mashq qiling."],
    }

    sprechen_reply_json = {
        "examiner_text_de": "Das klingt interessant! Wann möchten Sie das Fest genau planen?",
        "hint": "Konjunktiv II (Wir könnten...) ishlatib taklif bildiring.",
        "next_phase": "teil_2",
    }

    sprechen_eval_json = {
        "estimatedBand": "B1.1",
        "scoreTotal": 72,
        "confidenceMargin": 4,
        "confidencePct": 89,
        "criteria": [
            {"id": "CR-01", "nameDe": "Aufgabenerfüllung", "score": 13, "maxScore": 16, "band": "B1", "comment": "Vazifa bajarildi."},
            {"id": "CR-02", "nameDe": "Kohärenz & Flüssigkeit", "score": 11, "maxScore": 16, "band": "B1", "comment": "Ravonlik yaxshi."},
            {"id": "CR-03", "nameDe": "Wortschatz", "score": 12, "maxScore": 16, "band": "B1", "comment": "So'z boyligi yetarli."},
            {"id": "CR-04", "nameDe": "Strukturen (Grammatik)", "score": 11, "maxScore": 16, "band": "A2", "comment": "Perfektda sein/haben farqi."},
            {"id": "CR-05", "nameDe": "Aussprache & Intonation", "score": 12, "maxScore": 16, "band": "B1", "comment": "Tushunarli."},
            {"id": "CR-06", "nameDe": "Interaktion", "score": 13, "maxScore": 20, "band": "B1", "comment": "Tezkor reaksiya."},
        ],
        "evidence": [
            {
                "id": "EV-01",
                "tStart": 12,
                "tEnd": 19,
                "quoteDe": "Ich habe nach Berlin gefahren",
                "issueType": "grammar",
                "correctionDe": "Ich bin nach Berlin gefahren",
                "explanation": "Fahren fe'li Perfektda sein bilan keladi.",
            }
        ],
        "correctedTextDe": "Hallo! Ich bin nach Berlin gefahren.",
        "nextSteps": ["Perfekt (sein/haben) mashqi."],
    }

    call_queue = [schreiben_ai_json, sprechen_reply_json, sprechen_reply_json, sprechen_eval_json]

    orig_post = httpx.AsyncClient.post

    async def _fake_gemini_post(self, url, headers=None, json=None, **kwargs):
        if "generativelanguage.googleapis.com/v1beta/models/" in str(url):
            assert headers and headers.get("x-goog-api-key") == "test-gemini-key"
            assert json["generationConfig"]["responseMimeType"] == "application/json"
            next_obj = call_queue.pop(0)
            return _MockResponse(
                200,
                {"candidates": [{"content": {"parts": [{"text": __import__("json").dumps(next_obj)}]}}]},
            )
        return await orig_post(self, url, headers=headers, json=json, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "post", _fake_gemini_post)

    # 1. Schreiben evaluate (authenticated learner)
    sch_resp = await client.post(
        "/v1/practice/schreiben/evaluate",
        headers=auth_headers,
        json={
            "prompt_id": "b1-email-1",
            "prompt_text": "Schreiben Sie eine E-Mail an einen Freund.",
            "text": "Lieber Lukas, es tut mir leid, weil ich hatte keine Zeit.",
            "level": "B1",
            "locale": "uz",
        },
    )
    assert sch_resp.status_code == 200
    sch_data = sch_resp.json()
    assert sch_data["module"] == "schreiben"
    assert sch_data["scoreTotal"] == 78
    assert len(sch_data["criteria"]) == 6
    assert len(sch_data["evidence"]) == 1
    result_id = sch_data["result_id"]

    # Retrieve via GET /v1/attempts/{id}
    fetched = await client.get(f"/v1/attempts/{result_id}", headers=auth_headers)
    assert fetched.status_code == 200
    assert fetched.json()["id"] == result_id
    assert fetched.json()["scoreTotal"] == 78

    # Missing attempt -> 404
    missing = await client.get("/v1/attempts/non-existent-attempt-id", headers=auth_headers)
    assert missing.status_code == 404

    # 2. Sprechen reply (practice mode -> hint present; exam mode -> hint None)
    rep_practice = await client.post(
        "/v1/practice/sprechen/reply",
        headers=auth_headers,
        json={
            "level": "B1",
            "mode": "practice",
            "phase": "teil_1",
            "history": [],
            "user_text": "Ich möchte ein Abschiedsfest planen.",
            "locale": "uz",
        },
    )
    assert rep_practice.status_code == 200
    assert rep_practice.json()["examiner_text_de"]
    assert rep_practice.json()["hint"] is not None
    assert rep_practice.json()["next_phase"] == "teil_2"

    rep_exam = await client.post(
        "/v1/practice/sprechen/reply",
        headers=auth_headers,
        json={
            "level": "B1",
            "mode": "exam",
            "phase": "teil_1",
            "history": [],
            "user_text": "Ich möchte ein Abschiedsfest planen.",
            "locale": "uz",
        },
    )
    assert rep_exam.status_code == 200
    assert rep_exam.json()["hint"] is None

    # 3. Sprechen evaluate
    sp_eval = await client.post(
        "/v1/practice/sprechen/evaluate",
        headers=auth_headers,
        json={
            "level": "B1",
            "transcript": [
                {"speaker": "examiner", "text": "Hallo! Erzählen Sie bitte.", "timestamp_sec": 0},
                {"speaker": "user", "text": "Hallo! Ich habe nach Berlin gefahren.", "timestamp_sec": 12},
            ],
            "locale": "uz",
        },
    )
    assert sp_eval.status_code == 200
    sp_data = sp_eval.json()
    assert sp_data["module"] == "sprechen"
    assert len(sp_data["criteria"]) == 6
    assert sp_data["evidence"][0]["tStart"] == 12

    fetched_sp = await client.get(f"/v1/attempts/{sp_data['result_id']}", headers=auth_headers)
    assert fetched_sp.status_code == 200
    assert fetched_sp.json()["scoreTotal"] == 72
