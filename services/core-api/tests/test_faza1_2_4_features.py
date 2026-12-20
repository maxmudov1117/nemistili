"""Comprehensive tests for Faza 1, Faza 2 (Backend), and Faza 4 (AI Logging / Kill Switch)."""

from __future__ import annotations

import json
import uuid
from datetime import date, timedelta
from unittest.mock import AsyncMock

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.storage import LOCAL_FALLBACK_ROOT, StorageService
from app.modules.identity.models import UserRole
from app.modules.identity.service import IdentityService
from app.modules.identity.telegram_poller import process_telegram_update
from app.modules.practice.live_ai import clear_live_attempt_cache, strip_prompt_pii
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_super_admin_auto_grant_exam_date_and_audio_delete(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    # 1. Google login with SUPER_ADMIN_EMAILS (via env/settings) + email_verified=True auto-grants super_admin
    monkeypatch.setattr(get_settings(), "SUPER_ADMIN_EMAILS", "admin.test@sprachwerk.uz")
    svc = IdentityService(db_session)
    pair = await svc.login_with_google_userinfo(
        sub="google-sub-superadmin-1",
        email="Admin.Test@Sprachwerk.uz",
        email_verified=True,
        full_name="Test Super Admin",
    )
    await db_session.commit()
    assert UserRole.SUPER_ADMIN.value in pair.user.roles
    headers = {"Authorization": f"Bearer {pair.access_token}"}

    # 2. Update target_exam_date via PATCH /v1/auth/me
    exam_dt = (date.today() + timedelta(days=30)).isoformat()
    patch_resp = await client.patch(
        "/v1/auth/me",
        json={"target_exam_date": exam_dt, "target_cefr_level": "B2"},
        headers=headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["target_exam_date"] == exam_dt
    assert patch_resp.json()["target_cefr_level"] == "B2"

    # 3. Create speaking attempt with audio_ref, then DELETE /v1/auth/me/audio
    profile = await client.get("/v1/catalog/profiles/goethe-format-b1/B1")
    assert profile.status_code == 200
    sprechen_mod = next(m for m in profile.json()["modules"] if m["code"] == "sprechen")
    task_id = sprechen_mod["task_types"][0]["tasks"][0]["id"]

    att = await client.post("/v1/practice/attempts", json={"task_id": task_id}, headers=headers)
    assert att.status_code == 201
    attempt_id = att.json()["id"]

    storage = StorageService()
    audio_key = f"audio/{pair.user.id}/test_clip.webm"
    storage.upload_bytes(audio_key, b"fake-audio-bytes", "audio/webm")
    assert (LOCAL_FALLBACK_ROOT / audio_key).exists()

    sub = await client.post(
        f"/v1/practice/attempts/{attempt_id}/submit-speaking",
        json={
            "audio_ref": audio_key,
            "transcript": "Ich möchte am Samstag einen Ausflug machen.",
            "word_timestamps": [],
        },
        headers=headers,
    )
    assert sub.status_code == 200

    del_resp = await client.delete("/v1/auth/me/audio", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted_count"] == 1
    assert not (LOCAL_FALLBACK_ROOT / audio_key).exists()


@pytest.mark.asyncio
async def test_storage_service_upload_presign_and_delete():
    storage = StorageService()
    key = f"receipts/test/{uuid.uuid4().hex}_sample.png"
    uploaded_key = storage.upload_bytes(key, b"\x89PNG\r\n\x1a\nhello", "image/png")
    assert uploaded_key == key
    assert (LOCAL_FALLBACK_ROOT / key).exists()

    url = storage.get_presigned_url(key, expires_in=600)
    assert key in url

    assert storage.delete_object(key) is True
    assert not (LOCAL_FALLBACK_ROOT / key).exists()


@pytest.mark.asyncio
async def test_manual_card_payment_receipt_lifecycle(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    learner_id, learner_token = await create_user_and_token(
        db_session, phone="+998901234001", full_name="Sardor Learner"
    )
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998901234002",
        full_name="Super Admin",
        roles=[UserRole.SUPER_ADMIN],
    )

    # 1. Public/authenticated card info
    card_resp = await client.get("/v1/billing/card-info")
    assert card_resp.status_code == 200
    card_data = card_resp.json()
    assert card_data["card_number"] == get_settings().PAYMENT_CARD_NUMBER
    assert card_data["card_holder"] == get_settings().PAYMENT_CARD_HOLDER
    premium_plan = next(p for p in card_data["plans"] if p["code"] == "standart")

    # 2. Submit receipt (multipart/form-data)
    rcpt_resp = await client.post(
        "/v1/billing/receipts",
        headers={"Authorization": f"Bearer {learner_token}"},
        data={"plan_id": premium_plan["id"], "note": "Click orqali o'tkazdim"},
        files={"file": ("chek.jpg", b"\xff\xd8\xff\xe0fake-jpeg-data", "image/jpeg")},
    )
    assert rcpt_resp.status_code == 201
    rcpt = rcpt_resp.json()
    assert rcpt["status"] == "pending"
    assert rcpt["amount_tiyin"] == premium_plan["price_tiyin"]
    assert rcpt["receipt_url"] is not None

    # 3. Learner sees their receipt
    my_resp = await client.get(
        "/v1/billing/receipts/my",
        headers={"Authorization": f"Bearer {learner_token}"},
    )
    assert my_resp.status_code == 200
    assert len(my_resp.json()) == 1
    assert my_resp.json()[0]["id"] == rcpt["id"]

    # 4. Admin lists and approves receipt
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    list_resp = await client.get("/v1/admin/receipts", headers=admin_headers)
    assert list_resp.status_code == 200
    assert any(r["id"] == rcpt["id"] for r in list_resp.json())

    approve_resp = await client.post(
        f"/v1/admin/receipts/{rcpt['id']}/approve",
        json={"admin_note": "Tasdiqlandi"},
        headers=admin_headers,
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved"

    # Double-approve must fail cleanly
    dup_resp = await client.post(f"/v1/admin/receipts/{rcpt['id']}/approve", headers=admin_headers)
    assert dup_resp.status_code == 400

    # Verify subscription activated + immutable LedgerEntry written
    subs_resp = await client.get(
        "/v1/billing/subscriptions",
        headers={"Authorization": f"Bearer {learner_token}"},
    )
    assert subs_resp.status_code == 200
    assert subs_resp.json()[0]["status"] == "active"
    assert subs_resp.json()[0]["provider"] == "manual_card"

    ledger_resp = await client.get(
        "/v1/billing/ledger",
        headers={"Authorization": f"Bearer {learner_token}"},
    )
    assert ledger_resp.status_code == 200
    assert len(ledger_resp.json()) == 1
    assert ledger_resp.json()[0]["provider"] == "manual_card"
    assert ledger_resp.json()[0]["amount_tiyin"] == premium_plan["price_tiyin"]

    # 5. Submit second receipt and reject it
    rcpt2_resp = await client.post(
        "/v1/billing/receipts",
        headers={"Authorization": f"Bearer {learner_token}"},
        data={"plan_id": premium_plan["id"]},
        files={"file": ("chek2.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert rcpt2_resp.status_code == 201
    reject_resp = await client.post(
        f"/v1/admin/receipts/{rcpt2_resp.json()['id']}/reject",
        json={"admin_note": "Summa mos emas"},
        headers=admin_headers,
    )
    assert reject_resp.status_code == 200
    assert reject_resp.json()["status"] == "rejected"
    assert reject_resp.json()["admin_note"] == "Summa mos emas"


@pytest.mark.asyncio
async def test_telegram_bot_admin_auth_stats_and_inline_receipt_approval(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    _, learner_token = await create_user_and_token(
        db_session, phone="+998901234010", full_name="TG Buyer"
    )
    card_resp = await client.get("/v1/billing/card-info")
    premium_plan = next(p for p in card_resp.json()["plans"] if p["code"] == "premium-3m")

    rcpt_resp = await client.post(
        "/v1/billing/receipts",
        headers={"Authorization": f"Bearer {learner_token}"},
        data={"plan_id": premium_plan["id"]},
        files={"file": ("tg_chek.jpg", b"\xff\xd8\xff\xe0tg", "image/jpeg")},
    )
    receipt_id = rcpt_resp.json()["id"]

    sent_calls: list[tuple[str, dict]] = []

    class FakeHttpClient:
        async def post(self, url: str, json: dict | None = None, **kwargs):
            sent_calls.append((url, json or {}))
            return httpx.Response(200, json={"ok": True, "result": {"message_id": 101}})

    fake_http = FakeHttpClient()

    # 1. Wrong/static admin code rejected
    ok = await process_telegram_update(
        {"message": {"text": "/admin WRONG-CODE", "chat": {"id": 999001}, "from": {"id": 999001}}},
        "fake-bot-token",
        fake_http,  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok is False
    assert "noto'g'ri" in sent_calls[-1][1]["text"]

    # 2. Generate single-use invite token via POST /v1/admin/telegram-invite and redeem via /admin <token>
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998901234011",
        full_name="Admin TG Linker",
        roles=[UserRole.SUPER_ADMIN],
    )
    inv_resp = await client.post(
        "/v1/admin/telegram-invite",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert inv_resp.status_code == 201
    invite_token = inv_resp.json()["invite_token"]

    ok = await process_telegram_update(
        {
            "message": {
                "text": f"/admin {invite_token}",
                "chat": {"id": 999001},
                "from": {"id": 999001},
            }
        },
        "fake-bot-token",
        fake_http,  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok is True
    assert "Admin tasdiqlandi" in sent_calls[-1][1]["text"]

    # 3. /stats from unauthorized chat rejected
    ok_unauth = await process_telegram_update(
        {"message": {"text": "/stats", "chat": {"id": 888888}, "from": {"id": 888888}}},
        "fake-bot-token",
        fake_http,  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok_unauth is False
    assert "Ruxsat yo'q" in sent_calls[-1][1]["text"]

    # 4. /stats from authorized admin chat succeeds
    ok_stats = await process_telegram_update(
        {"message": {"text": "/stats", "chat": {"id": 999001}, "from": {"id": 999001}}},
        "fake-bot-token",
        fake_http,  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok_stats is True
    assert "Statistika" in sent_calls[-1][1]["text"]
    assert "Kutilayotgan cheklar: 1" in sent_calls[-1][1]["text"]

    # 5. Inline callback_query approves receipt
    ok_cb = await process_telegram_update(
        {
            "callback_query": {
                "id": "cb-123",
                "data": f"approve_rcpt:{receipt_id}",
                "from": {"id": 999001},
                "message": {
                    "message_id": 55,
                    "chat": {"id": 999001},
                    "caption": "Yangi to'lov cheki",
                },
            }
        },
        "fake-bot-token",
        fake_http,  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok_cb is True
    assert any("answerCallbackQuery" in url for url, _ in sent_calls)
    assert any("editMessageCaption" in url and "✅ Tasdiqlandi" in payload.get("caption", "") for url, payload in sent_calls)

    # Confirm subscription became active
    subs_resp = await client.get(
        "/v1/billing/subscriptions",
        headers={"Authorization": f"Bearer {learner_token}"},
    )
    assert subs_resp.json()[0]["status"] == "active"


@pytest.mark.asyncio
async def test_admin_panel_leads_plans_tests_users_broadcast_and_reminders(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    learner_id, learner_token = await create_user_and_token(
        db_session, phone="+998901234020", full_name="Madina B1"
    )
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998901234021",
        full_name="Admin Root",
        roles=[UserRole.SUPER_ADMIN],
    )
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Link telegram_id & target_exam_date for learner to test broadcast & countdown reminders
    id_svc = IdentityService(db_session)
    learner_user = await id_svc.get_user_by_id(uuid.UUID(learner_id))
    assert learner_user is not None
    learner_user.telegram_id = "777555111"
    from datetime import datetime, timezone
    learner_user.target_exam_date = datetime.now(timezone.utc).date() + timedelta(days=14)
    await db_session.commit()

    # RBAC check: learner cannot access /v1/admin/analytics
    forb = await client.get("/v1/admin/analytics", headers={"Authorization": f"Bearer {learner_token}"})
    assert forb.status_code == 403

    # 1. Public B2B demo lead submission (no auth)
    lead_resp = await client.post(
        "/v1/leads/b2b-demo",
        json={
            "name": "Shoxrux",
            "organization": "Deutsch Zentrum Tashkent",
            "phone": "+998909998877",
            "students_band": "50-200",
            "notes": "B1 guruhlar uchun",
        },
    )
    assert lead_resp.status_code == 201
    lead_id = lead_resp.json()["id"]

    leads_list = await client.get("/v1/admin/leads", headers=admin_headers)
    assert leads_list.status_code == 200
    assert any(l["id"] == lead_id for l in leads_list.json())

    lead_upd = await client.patch(
        f"/v1/admin/leads/{lead_id}",
        json={"status": "contacted", "notes": "Qo'ng'iroq qilindi"},
        headers=admin_headers,
    )
    assert lead_upd.status_code == 200
    assert lead_upd.json()["status"] == "contacted"

    # 2. Admin Plans CRUD
    new_plan = await client.post(
        "/v1/admin/plans",
        json={
            "code": "premium-yearly",
            "name": "Premium Yillik",
            "tier": "premium",
            "price_tiyin": 89_000_000,
            "billing_period_days": 365,
            "trial_days": 0,
        },
        headers=admin_headers,
    )
    assert new_plan.status_code == 201
    plan_id = new_plan.json()["id"]

    upd_plan = await client.patch(
        f"/v1/admin/plans/{plan_id}",
        json={"price_tiyin": 79_000_000, "name": "Premium Yillik (Aksiya)"},
        headers=admin_headers,
    )
    assert upd_plan.status_code == 200
    assert upd_plan.json()["price_tiyin"] == 79_000_000

    # 3. Admin Users & manual plan assignment / revocation
    users_resp = await client.get("/v1/admin/users?q=Madina", headers=admin_headers)
    assert users_resp.status_code == 200
    assert users_resp.json()["total"] == 1

    assign_resp = await client.patch(
        f"/v1/admin/users/{learner_id}/plan",
        json={"plan_id": plan_id},
        headers=admin_headers,
    )
    assert assign_resp.status_code == 200
    assert assign_resp.json()["subscription_status"] == "active"

    # 4. Admin Codeless Tests CRUD
    test_create = await client.post(
        "/v1/admin/tests",
        json={
            "module_code": "sprechen",
            "cefr_code": "B2",
            "title": "Präsentation: Homeoffice vs. Büro",
            "prompt_json": {"instructions_de": "Halten Sie eine kurze Präsentation."},
            "skill_tags": ["argumentation"],
            "status": "published",
        },
        headers=admin_headers,
    )
    assert test_create.status_code == 201
    created_test_id = test_create.json()["id"]

    test_patch = await client.patch(
        f"/v1/admin/tests/{created_test_id}",
        json={"title": "Präsentation: Homeoffice (Updated)", "status": "published"},
        headers=admin_headers,
    )
    assert test_patch.status_code == 200
    assert test_patch.json()["title"] == "Präsentation: Homeoffice (Updated)"

    tests_list = await client.get("/v1/admin/tests?module_code=sprechen&cefr_code=B2", headers=admin_headers)
    assert tests_list.status_code == 200
    assert any(t["id"] == created_test_id for t in tests_list.json())

    # 5. Admin Analytics
    analytics_resp = await client.get("/v1/admin/analytics", headers=admin_headers)
    assert analytics_resp.status_code == 200
    adata = analytics_resp.json()
    assert adata["summary"]["total_users"] >= 2
    assert adata["summary"]["premium_users"] >= 1
    assert len(adata["daily_series"]) == 14

    # 6. Broadcast & Exam Countdown Reminders (mocking send_telegram_text)
    mock_send = AsyncMock(return_value=777)
    monkeypatch.setattr("app.modules.admin_cms.service.send_telegram_text", mock_send)

    bc_resp = await client.post(
        "/v1/admin/broadcast",
        json={"segment": "premium", "message": "Yangi B2 mashqlari qo'shildi!"},
        headers=admin_headers,
    )
    assert bc_resp.status_code == 200
    assert bc_resp.json()["targeted"] == 1
    assert bc_resp.json()["sent"] == 1

    rem_resp = await client.post("/v1/admin/reminders/send-exam-countdown", headers=admin_headers)
    assert rem_resp.status_code == 200
    assert rem_resp.json()["sent"] == 1
    assert any("Imtihongacha 14 kun qoldi" in call.args[1] for call in mock_send.call_args_list)


@pytest.mark.asyncio
async def test_learner_dashboard_and_ai_logging_kill_switch_and_pii_strip(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    clear_live_attempt_cache()
    learner_id, learner_token = await create_user_and_token(
        db_session, phone="+998901234030", full_name="Jasur Dashboard"
    )
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998901234031",
        full_name="Admin AI",
        roles=[UserRole.SUPER_ADMIN],
    )
    learner_headers = {"Authorization": f"Bearer {learner_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Set target exam date
    from datetime import datetime, timezone
    exam_dt = (datetime.now(timezone.utc).date() + timedelta(days=20)).isoformat()
    await client.patch("/v1/auth/me", json={"target_exam_date": exam_dt}, headers=learner_headers)

    # Learner dashboard returns real DB structure
    dash_resp = await client.get("/v1/practice/dashboard", headers=learner_headers)
    assert dash_resp.status_code == 200
    dash = dash_resp.json()
    assert dash["target_exam_date"] == exam_dt
    assert dash["days_until_exam"] == 20
    assert dash["active_plan"]["tier"] == "freemium"
    assert set(dash["skill_scores"].keys()) == {"lesen", "hoeren", "schreiben", "sprechen"}

    # PII stripping check
    stripped = strip_prompt_pii("Mening emailim test@example.com, tel +998901234567, karta 9860 1901 1271 6385")
    assert "test@example.com" not in stripped
    assert "+998901234567" not in stripped
    assert "9860 1901 1271 6385" not in stripped

    # Mock Gemini call to verify AIRequestLog persistence + PII stripped before sending
    captured_payloads: list[dict] = []

    class FakeGeminiClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url: str, headers=None, json=None, **kwargs):
            captured_payloads.append(json or {})
            return httpx.Response(
                200,
                json={
                    "usageMetadata": {"promptTokenCount": 250, "candidatesTokenCount": 180},
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": (
                                            '{"estimatedBand":"B1.2","scoreTotal":78,"confidenceMargin":4,'
                                            '"confidencePct":88,"criteria":[],"evidence":[],'
                                            '"correctedTextDe":"Hallo Lukas!","nextSteps":["Ko\'proq mashq qiling"]}'
                                        )
                                    }
                                ]
                            }
                        }
                    ],
                },
            )

    monkeypatch.setattr("app.modules.practice.live_ai.httpx.AsyncClient", FakeGeminiClient)
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "test-fake-gemini-key")

    eval_resp = await client.post(
        "/v1/practice/schreiben/evaluate",
        headers=learner_headers,
        json={
            "prompt_id": "b1-1",
            "text": "Hallo Lukas, ruf mich unter +998901234567 oder ali@mail.uz an!",
            "level": "B1",
            "locale": "uz",
        },
    )
    assert eval_resp.status_code == 200
    assert eval_resp.json()["scoreTotal"] == 78
    # Verify PII was stripped from outgoing Gemini prompt
    sent_prompt = captured_payloads[0]["contents"][0]["parts"][0]["text"]
    assert "ali@mail.uz" not in sent_prompt
    assert "+998901234567" not in sent_prompt

    # Verify AIRequestLog recorded in analytics
    analytics_resp = await client.get("/v1/admin/analytics", headers=admin_headers)
    assert analytics_resp.status_code == 200
    assert analytics_resp.json()["summary"]["ai_tokens_today"] >= 430
    assert analytics_resp.json()["summary"]["ai_cost_today_usd"] > 0

    # Enable free_tier_kill_switch -> blocks free/guest user with 429 Uzbek message
    kc_resp = await client.patch(
        "/v1/admin/ai-controls",
        json={"free_tier_kill_switch": True},
        headers=admin_headers,
    )
    assert kc_resp.status_code == 200
    assert kc_resp.json()["free_tier_kill_switch"] is True

    blocked_resp = await client.post(
        "/v1/practice/schreiben/evaluate",
        headers=learner_headers,
        json={"prompt_id": "b1-1", "text": "Hallo Welt!", "level": "B1", "locale": "uz"},
    )
    assert blocked_resp.status_code == 429
    assert blocked_resp.json()["code"] == "AI_FREE_TIER_PAUSED"

    # Upgrade learner to premium -> bypasses free_tier_kill_switch!
    plans_resp = await client.get("/v1/admin/plans", headers=admin_headers)
    prem_plan = next(p for p in plans_resp.json() if p["tier"] == "premium")
    await client.patch(
        f"/v1/admin/users/{learner_id}/plan",
        json={"plan_id": prem_plan["id"]},
        headers=admin_headers,
    )
    allowed_resp = await client.post(
        "/v1/practice/schreiben/evaluate",
        headers=learner_headers,
        json={"prompt_id": "b1-1", "text": "Hallo Welt!", "level": "B1", "locale": "uz"},
    )
    assert allowed_resp.status_code == 200

    # Lower daily_budget_usd below today's spent cost -> returns 503 for everyone
    await client.patch(
        "/v1/admin/ai-controls",
        json={"daily_budget_usd": 0.0000001, "free_tier_kill_switch": False},
        headers=admin_headers,
    )
    budget_resp = await client.post(
        "/v1/practice/schreiben/evaluate",
        headers=learner_headers,
        json={"prompt_id": "b1-1", "text": "Hallo Welt!", "level": "B1", "locale": "uz"},
    )
    assert budget_resp.status_code == 503
    assert budget_resp.json()["code"] == "AI_DAILY_BUDGET_EXCEEDED"
