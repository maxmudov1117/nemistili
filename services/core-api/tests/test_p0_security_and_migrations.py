"""P0 security, anti-fraud, consent, brute-force, and Alembic migration tests."""

from __future__ import annotations

import hashlib
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config as AlembicConfig
from sqlalchemy import create_engine, inspect as sa_inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.modules.admin_cms.models import AdminAuditLog
from app.modules.identity.models import UserConsent, UserRole
from app.modules.identity.service import IdentityService
from app.modules.identity.telegram_poller import (
    clear_telegram_login_sessions,
    create_telegram_login_code,
    process_telegram_update,
    should_start_telegram_poller,
)
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_one_time_admin_bot_invite_token_single_use_and_audit(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    clear_telegram_login_sessions()
    _, learner_token = await create_user_and_token(db_session, phone="+998901235001", full_name="Regular Learner")
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998901235002",
        full_name="Root Admin",
        roles=[UserRole.SUPER_ADMIN],
    )

    # Learner cannot create admin invite token
    forb = await client.post("/v1/admin/telegram-invite", headers={"Authorization": f"Bearer {learner_token}"})
    assert forb.status_code == 403

    # Super admin creates 10-minute single-use invite token
    inv = await client.post("/v1/admin/telegram-invite", headers={"Authorization": f"Bearer {admin_token}"})
    assert inv.status_code == 201
    data = inv.json()
    raw_token = data["invite_token"]
    assert len(raw_token) >= 24
    assert data["expires_in"] == 600
    assert data["command"] == f"/admin {raw_token}"

    # Audit log must record creation WITHOUT storing the raw token
    logs = (
        await db_session.execute(
            select(AdminAuditLog).where(AdminAuditLog.action == "admin.telegram_invite.create")
        )
    ).scalars().all()
    assert len(logs) == 1
    assert raw_token not in str(logs[0].details_json)
    assert logs[0].details_json["token_prefix"] == raw_token[:6]

    sent: list[dict] = []

    class FakeHttp:
        async def post(self, url: str, json: dict | None = None, **kwargs):
            sent.append(json or {})
            return httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})

    # First redemption succeeds
    ok1 = await process_telegram_update(
        {"message": {"text": f"/admin {raw_token}", "chat": {"id": 55501}, "from": {"id": 55501}}},
        "bot-tok",
        FakeHttp(),  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok1 is True

    # Second redemption of same token MUST fail (single-use)
    ok2 = await process_telegram_update(
        {"message": {"text": f"/admin {raw_token}", "chat": {"id": 55502}, "from": {"id": 55502}}},
        "bot-tok",
        FakeHttp(),  # type: ignore[arg-type]
        db_session=db_session,
    )
    assert ok2 is False
    assert "noto'g'ri" in sent[-1]["text"]


@pytest.mark.asyncio
async def test_telegram_6_digit_code_brute_force_lockout_and_poller_flag(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
):
    clear_telegram_login_sessions()
    valid_code = create_telegram_login_code(
        telegram_id="880011",
        first_name="Ali",
        username="ali_tg",
        chat_id="880011",
    )

    # 4 failed attempts -> 400 INVALID_TELEGRAM_CODE
    for i in range(4):
        resp = await client.post(
            "/v1/auth/telegram/verify-code",
            json={"code": f"00000{i}", "age_confirmed": True, "terms_and_ai_consent": True},
        )
        assert resp.status_code == 400
        assert resp.json()["code"] == "INVALID_TELEGRAM_CODE"

    # 5th failed attempt triggers lockout -> 429 TOO_MANY_ATTEMPTS
    resp5 = await client.post(
        "/v1/auth/telegram/verify-code",
        json={"code": "999999", "age_confirmed": True, "terms_and_ai_consent": True},
    )
    assert resp5.status_code == 429
    assert resp5.json()["code"] == "TOO_MANY_ATTEMPTS"

    # Even submitting the previously valid code is now blocked with 429
    resp6 = await client.post(
        "/v1/auth/telegram/verify-code",
        json={"code": valid_code, "age_confirmed": True, "terms_and_ai_consent": True},
    )
    assert resp6.status_code == 429
    assert resp6.json()["code"] == "TOO_MANY_ATTEMPTS"

    # Poller flag check
    monkeypatch.setattr(get_settings(), "TELEGRAM_POLLER_ENABLED", False)
    assert should_start_telegram_poller() is False


@pytest.mark.asyncio
async def test_google_super_admin_requires_email_verified_and_no_hardcoded_email(
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    # Default Settings must not hardcode any email
    fresh_default = Settings.model_fields["SUPER_ADMIN_EMAILS"].default
    assert fresh_default == ""

    monkeypatch.setattr(
        get_settings(),
        "SUPER_ADMIN_EMAILS",
        "unverified-owner@sprachwerk.uz,owner@sprachwerk.uz",
    )
    svc = IdentityService(db_session)

    # email_verified=False MUST NOT grant super_admin and MUST NOT store unverified email
    unverified_pair = await svc.login_with_google_userinfo(
        sub="google-sub-unverified-1",
        email="unverified-owner@sprachwerk.uz",
        email_verified=False,
        full_name="Unverified",
    )
    await db_session.commit()
    assert UserRole.SUPER_ADMIN.value not in unverified_pair.user.roles
    assert unverified_pair.user.roles == [UserRole.LEARNER.value]
    assert unverified_pair.user.email is None

    # email_verified=True grants super_admin
    verified_pair = await svc.login_with_google_userinfo(
        sub="google-sub-verified-1",
        email="OWNER@sprachwerk.uz",
        email_verified=True,
        full_name="Verified Owner",
    )
    await db_session.commit()
    assert UserRole.SUPER_ADMIN.value in verified_pair.user.roles


@pytest.mark.asyncio
async def test_receipt_sha256_anti_fraud_duplicate_rejection_and_reference_code(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    _, learner_token = await create_user_and_token(db_session, phone="+998901235010", full_name="Receipt User")
    card_resp = await client.get("/v1/billing/card-info")
    plan = next(p for p in card_resp.json()["plans"] if p["price_tiyin"] > 0)

    receipt_bytes = b"\xff\xd8\xff\xe0unique-receipt-image-bytes-2026"
    expected_sha = hashlib.sha256(receipt_bytes).hexdigest()

    # First upload succeeds with file_sha256 and SW-... reference code
    r1 = await client.post(
        "/v1/billing/receipts",
        headers={"Authorization": f"Bearer {learner_token}"},
        data={"plan_id": plan["id"]},
        files={"file": ("chek1.jpg", receipt_bytes, "image/jpeg")},
    )
    assert r1.status_code == 201
    body1 = r1.json()
    assert body1["file_sha256"] == expected_sha
    assert body1["payment_reference_code"].startswith("SW-")

    # Uploading exact same bytes again -> 409 DUPLICATE_RECEIPT_FILE
    r2 = await client.post(
        "/v1/billing/receipts",
        headers={"Authorization": f"Bearer {learner_token}"},
        data={"plan_id": plan["id"]},
        files={"file": ("chek_copy.jpg", receipt_bytes, "image/jpeg")},
    )
    assert r2.status_code == 409
    assert r2.json()["code"] == "DUPLICATE_RECEIPT_FILE"


@pytest.mark.asyncio
async def test_user_consent_validation_and_persistence(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    clear_telegram_login_sessions()
    code = create_telegram_login_code(telegram_id="770099", first_name="Kamola", chat_id="770099")

    # Reject when age_confirmed or terms_and_ai_consent is False
    bad1 = await client.post(
        "/v1/auth/telegram/verify-code",
        json={"code": code, "age_confirmed": False, "terms_and_ai_consent": True},
    )
    assert bad1.status_code == 400
    assert bad1.json()["code"] == "CONSENT_REQUIRED"

    bad2 = await client.post(
        "/v1/auth/telegram/verify-code",
        json={"code": code, "age_confirmed": True, "terms_and_ai_consent": False},
    )
    assert bad2.status_code == 400
    assert bad2.json()["code"] == "CONSENT_REQUIRED"

    # Succeeds when both are True and persists UserConsent record
    ok = await client.post(
        "/v1/auth/telegram/verify-code",
        json={
            "code": code,
            "age_confirmed": True,
            "terms_and_ai_consent": True,
            "consent_version": "v1.1",
        },
    )
    assert ok.status_code == 200
    user_id = ok.json()["user"]["id"]

    consents = (await db_session.execute(select(UserConsent))).scalars().all()
    assert any(
        str(c.user_id) == user_id
        and c.age_confirmed is True
        and c.terms_and_ai_consent is True
        and c.consent_version == "v1.1"
        for c in consents
    )

    # Google OAuth callback redirects with consent_required if state has age_confirmed=False
    login_resp = await client.get("/v1/auth/google/login?age_confirmed=false", follow_redirects=False)
    assert login_resp.status_code == 302
    from urllib.parse import parse_qs, urlparse

    state = parse_qs(urlparse(login_resp.headers["location"]).query)["state"][0]
    cb_resp = await client.get(f"/v1/auth/google/callback?code=fake&state={state}", follow_redirects=False)
    assert cb_resp.status_code == 302
    assert "error=consent_required" in cb_resp.headers["location"]


def test_alembic_0002_upgrade_and_downgrade_reversible(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "alembic_p0_test.db"
    async_url = f"sqlite+aiosqlite:///{db_file}"
    sync_url = f"sqlite:///{db_file}"

    monkeypatch.setattr(get_settings(), "DATABASE_URL", async_url)

    core_api_root = Path(__file__).resolve().parent.parent
    alembic_cfg = AlembicConfig(str(core_api_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(core_api_root / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", async_url)

    # Upgrade to head (0001 -> 0002)
    command.upgrade(alembic_cfg, "head")
    eng = create_engine(sync_url)
    try:
        insp = sa_inspect(eng)
        assert insp.has_table("identity_user_consents")
        rcpt_cols = {c["name"] for c in insp.get_columns("billing_manual_receipts")}
        assert "file_sha256" in rcpt_cols
        assert "payment_reference_code" in rcpt_cols
    finally:
        eng.dispose()

    # Downgrade to 0001_initial_schema
    command.downgrade(alembic_cfg, "0001_initial_schema")
    eng = create_engine(sync_url)
    try:
        insp = sa_inspect(eng)
        assert not insp.has_table("identity_user_consents")
        rcpt_cols = {c["name"] for c in insp.get_columns("billing_manual_receipts")}
        assert "file_sha256" not in rcpt_cols
        assert "payment_reference_code" not in rcpt_cols
    finally:
        eng.dispose()

    # Re-upgrade to head cleanly
    command.upgrade(alembic_cfg, "head")
    eng = create_engine(sync_url)
    try:
        insp = sa_inspect(eng)
        assert insp.has_table("identity_user_consents")
    finally:
        eng.dispose()


def test_config_normalizes_secret_key_and_non_empty_webhook_secrets():
    cfg = Settings(
        _env_file=None,
        APP_ENV="development",
        SECRET_KEY="custom-super-secret-env-key-32bytes-min",
        PAYME_SECRET_KEY="",
        CLICK_SECRET_KEY="",
        UZUM_SECRET_KEY="",
    )
    assert cfg.JWT_SECRET_KEY == "custom-super-secret-env-key-32bytes-min"
    assert cfg.PAYME_SECRET_KEY == "payme-dev-secret"
    assert cfg.CLICK_SECRET_KEY == "click-dev-secret"
    assert cfg.UZUM_SECRET_KEY == "uzum-dev-secret"


@pytest.mark.asyncio
async def test_paid_plan_subscription_starts_trial_and_receipt_format_enforced(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    _, learner_token = await create_user_and_token(db_session, phone="+998901235020", full_name="Pay Guard")
    headers = {"Authorization": f"Bearer {learner_token}"}

    # Paid plan (standart, trial_days=0) MUST NOT activate without payment
    sub_resp = await client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": "payme"},
        headers=headers,
    )
    assert sub_resp.status_code == 201
    assert sub_resp.json()["status"] == "trial"

    card_resp = await client.get("/v1/billing/card-info")
    plan = next(p for p in card_resp.json()["plans"] if p["price_tiyin"] > 0)

    # Reject non-JPEG/PNG/WebP/PDF payload (e.g. HTML/SVG XSS attempt)
    bad_fmt = await client.post(
        "/v1/billing/receipts",
        headers=headers,
        data={"plan_id": plan["id"]},
        files={"file": ("xss.svg", b"<svg onload=alert(1)>", "image/svg+xml")},
    )
    assert bad_fmt.status_code == 400
    assert bad_fmt.json()["code"] == "INVALID_RECEIPT_FORMAT"

    # Reject oversized receipt (> 10 MB)
    oversize_payload = b"%PDF-1.4\n" + (b"A" * (10 * 1024 * 1024 + 100))
    too_big = await client.post(
        "/v1/billing/receipts",
        headers=headers,
        data={"plan_id": plan["id"]},
        files={"file": ("huge.pdf", oversize_payload, "application/pdf")},
    )
    assert too_big.status_code == 413
    assert too_big.json()["code"] == "RECEIPT_FILE_TOO_LARGE"


@pytest.mark.asyncio
async def test_idor_assessment_audio_ref_and_idempotency_user_isolation(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
):
    _, u1_token = await create_user_and_token(db_session, phone="+998901235031", full_name="User One")
    _, u2_token = await create_user_and_token(db_session, phone="+998901235032", full_name="User Two")
    u1_headers = {"Authorization": f"Bearer {u1_token}"}
    u2_headers = {"Authorization": f"Bearer {u2_token}"}

    # Start a placement attempt for User One
    start_resp = await client.post("/v1/practice/placement/start", json={"target_cefr": "B1"}, headers=u1_headers)
    assert start_resp.status_code == 201
    attempt_id = start_resp.json()["tasks"][0]["attempt_id"]

    # Unsafe audio_ref (traversal or receipts/) must be rejected 400
    for unsafe_ref in ("receipts/victim/chek.jpg", "../secret.wav", "/etc/passwd"):
        bad_audio = await client.post(
            f"/v1/practice/attempts/{attempt_id}/submit-speaking",
            json={"audio_ref": unsafe_ref, "transcript": "Hallo", "word_timestamps": []},
            headers=u1_headers,
        )
        assert bad_audio.status_code == 400
        assert bad_audio.json()["code"] == "INVALID_AUDIO_REF"

    # User Two MUST NOT view User One's attempt assessments (403 FORBIDDEN)
    idor_resp = await client.get(f"/v1/assessments/attempts/{attempt_id}", headers=u2_headers)
    assert idor_resp.status_code == 403
    assert idor_resp.json()["code"] == "FORBIDDEN"

    # User One succeeds (200)
    owner_resp = await client.get(f"/v1/assessments/attempts/{attempt_id}", headers=u1_headers)
    assert owner_resp.status_code == 200

    # Idempotency-Key collision across different users MUST NOT replay User One's response
    shared_key = "shared-idem-key-123"
    r1 = await client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": "payme"},
        headers={**u1_headers, "Idempotency-Key": shared_key},
    )
    r2 = await client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": "payme"},
        headers={**u2_headers, "Idempotency-Key": shared_key},
    )
    assert r1.status_code == 201 and r2.status_code == 201
    assert r2.headers.get("X-Idempotency-Replayed") is None
    assert r1.json()["user_id"] != r2.json()["user_id"]


@pytest.mark.asyncio
async def test_tts_s3_cache_hit_miss_azure_and_locale_guard(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.core.storage import LOCAL_FALLBACK_ROOT

    # 1. Unsupported locale rejected 400
    bad_locale = await client.get("/v1/practice/tts", params={"text": "Hello", "tl": "en"})
    assert bad_locale.status_code == 400
    assert bad_locale.json()["code"] == "UNSUPPORTED_TTS_LOCALE"

    # 2. Configure Azure Neural TTS key & track outbound calls
    monkeypatch.setattr(get_settings(), "AZURE_SPEECH_KEY", "test-azure-speech-key")
    monkeypatch.setattr(get_settings(), "AZURE_SPEECH_REGION", "germanywestcentral")
    monkeypatch.setattr(get_settings(), "AZURE_TTS_VOICE", "de-DE-KatjaNeural")

    azure_calls: list[dict] = []

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, content=None, **kwargs):
            azure_calls.append({"url": url, "headers": headers or {}, "content": content})
            return httpx.Response(200, content=b"ID3-fake-azure-mp3-bytes")

    monkeypatch.setattr("app.modules.practice.router.httpx.AsyncClient", FakeAsyncClient)

    sample_text = f"Guten Tag Sprachwerk Cache Test {hashlib.sha256(b'tts-seed').hexdigest()[:8]}"
    text_hash = hashlib.sha256(sample_text.encode("utf-8")).hexdigest()
    cached_file = LOCAL_FALLBACK_ROOT / f"tts_cache/de/de-DE-KatjaNeural/{text_hash}.mp3"
    if cached_file.exists():
        cached_file.unlink()

    try:
        # 1st call -> MISS -> hits Azure SSML -> stores in cache
        r1 = await client.get("/v1/practice/tts", params={"text": sample_text, "tl": "de"})
        assert r1.status_code == 200
        assert r1.headers.get("X-TTS-Cache") == "MISS"
        assert r1.headers.get("X-TTS-Provider") == "azure-neural-tts"
        assert r1.content == b"ID3-fake-azure-mp3-bytes"
        assert len(azure_calls) == 1
        assert "germanywestcentral.tts.speech.microsoft.com" in azure_calls[0]["url"]
        assert azure_calls[0]["headers"]["Ocp-Apim-Subscription-Key"] == "test-azure-speech-key"
        assert cached_file.exists()

        # 2nd call -> HIT -> zero outbound HTTP requests
        r2 = await client.get("/v1/practice/tts", params={"text": sample_text, "tl": "de-DE"})
        assert r2.status_code == 200
        assert r2.headers.get("X-TTS-Cache") == "HIT"
        assert r2.headers.get("X-TTS-Provider") == "s3-cache"
        assert r2.content == b"ID3-fake-azure-mp3-bytes"
        assert len(azure_calls) == 1
    finally:
        if cached_file.exists():
            cached_file.unlink()


@pytest.mark.asyncio
async def test_freemium_daily_ai_limit_enforced_and_premium_exempt(
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    import uuid
    from app.modules.analytics_events.schemas import AIRequestLogCreate
    from app.modules.analytics_events.service import AnalyticsService
    from app.modules.practice.live_ai import _enforce_ai_guardrails
    from app.core.errors import AppError

    free_uid = uuid.uuid4()
    premium_uid = uuid.uuid4()
    analytics_svc = AnalyticsService(db_session)

    # Seed 3 AI requests today (matching default free_daily_limit = 3)
    for i in range(3):
        await analytics_svc.log_ai_request(
            free_uid,
            AIRequestLogCreate(
                trace_id=f"tr-free-{i}",
                module_code="schreiben",
                model_name="gemini-3.5-flash-lite",
                prompt_version="v1.0",
                latency_ms=100,
                input_tokens=50,
                output_tokens=50,
                estimated_cost_tiyin=10,
                status="success",
            ),
        )
    await db_session.commit()

    # Freemium user at limit -> 429 AI_FREE_DAILY_LIMIT_REACHED
    with pytest.raises(AppError) as exc_info:
        await _enforce_ai_guardrails(db_session, user_id=free_uid, is_premium=False)
    assert exc_info.value.status_code == 429
    assert exc_info.value.code == "AI_FREE_DAILY_LIMIT_REACHED"

    # Premium user is exempt from free_daily_limit
    await _enforce_ai_guardrails(db_session, user_id=premium_uid, is_premium=True)
    await _enforce_ai_guardrails(db_session, user_id=free_uid, is_premium=True)


def test_alembic_does_not_disable_existing_app_loggers(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    import logging

    errors_logger = logging.getLogger("sprachwerk.errors")
    errors_logger.disabled = False

    db_file = tmp_path / "alembic_logger_test.db"
    async_url = f"sqlite+aiosqlite:///{db_file}"
    monkeypatch.setattr(get_settings(), "DATABASE_URL", async_url)

    core_api_root = Path(__file__).resolve().parent.parent
    alembic_cfg = AlembicConfig(str(core_api_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(core_api_root / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", async_url)

    command.upgrade(alembic_cfg, "head")
    assert logging.getLogger("sprachwerk.errors").disabled is False


def _make_fake_google_client(userinfo_payload: dict):
    class _FakeGoogleClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url: str, data=None, **kwargs):
            return httpx.Response(200, json={"access_token": "fake-google-access-token"})

        async def get(self, url: str, headers=None, **kwargs):
            return httpx.Response(200, json=userinfo_payload)

    return _FakeGoogleClient


async def _get_valid_oauth_state(client: httpx.AsyncClient) -> str:
    from urllib.parse import parse_qs, urlparse

    resp = await client.get(
        "/v1/auth/google/login?age_confirmed=true&terms_and_ai_consent=true",
        follow_redirects=False,
    )
    assert resp.status_code == 302
    return parse_qs(urlparse(resp.headers["location"]).query)["state"][0]


@pytest.mark.asyncio
async def test_google_oauth_existing_email_case_insensitive_links_without_500(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.modules.identity.models import User

    existing = User(
        email="Aziz@Example.Uz",
        full_name="Aziz Existing",
        google_sub=None,
        roles=[UserRole.LEARNER.value],
    )
    db_session.add(existing)
    await db_session.commit()

    monkeypatch.setattr(
        "app.modules.identity.router.httpx.AsyncClient",
        _make_fake_google_client(
            {
                "sub": "google-sub-aziz-link",
                "email": "aziz@example.uz",
                "email_verified": True,
                "name": "Aziz Karimov",
            }
        ),
    )

    state = await _get_valid_oauth_state(client)
    cb = await client.get(f"/v1/auth/google/callback?code=ok&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert "access_token=" in cb.headers["location"]

    await db_session.refresh(existing)
    assert existing.google_sub == "google-sub-aziz-link"


@pytest.mark.asyncio
async def test_google_oauth_existing_email_unverified_redirects_cleanly(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.modules.identity.models import User

    existing = User(
        email="unverified-existing@example.uz",
        full_name="Existing User",
        google_sub=None,
        roles=[UserRole.LEARNER.value],
    )
    db_session.add(existing)
    await db_session.commit()

    monkeypatch.setattr(
        "app.modules.identity.router.httpx.AsyncClient",
        _make_fake_google_client(
            {
                "sub": "google-sub-unverified-existing",
                "email": "unverified-existing@example.uz",
                "email_verified": False,
                "name": "Existing User",
            }
        ),
    )

    state = await _get_valid_oauth_state(client)
    cb = await client.get(f"/v1/auth/google/callback?code=ok&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert "error=google_email_not_verified" in cb.headers["location"]


@pytest.mark.asyncio
async def test_google_oauth_empty_email_and_oversized_name_and_user_agent(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.modules.identity.models import DeviceSession, User

    long_name = "A" * 350
    long_ua = "Mozilla/5.0 " + ("X" * 650)

    for idx in (1, 2):
        monkeypatch.setattr(
            "app.modules.identity.router.httpx.AsyncClient",
            _make_fake_google_client(
                {
                    "sub": f"google-sub-empty-email-{idx}",
                    "email": "",
                    "email_verified": True,
                    "name": long_name,
                }
            ),
        )
        state = await _get_valid_oauth_state(client)
        cb = await client.get(
            f"/v1/auth/google/callback?code=ok&state={state}",
            headers={"user-agent": long_ua},
            follow_redirects=False,
        )
        assert cb.status_code == 302
        assert "access_token=" in cb.headers["location"]

    users = (
        await db_session.execute(
            select(User).where(User.google_sub.in_(["google-sub-empty-email-1", "google-sub-empty-email-2"]))
        )
    ).scalars().all()
    assert len(users) == 2
    for u in users:
        assert u.email is None
        assert len(u.full_name) <= 255

    sessions = (
        await db_session.execute(select(DeviceSession).where(DeviceSession.user_id == users[0].id))
    ).scalars().all()
    assert len(sessions) == 1
    assert sessions[0].user_agent is not None
    assert len(sessions[0].user_agent) <= 512


@pytest.mark.asyncio
async def test_google_oauth_email_linked_to_other_sub_returns_conflict_redirect(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.modules.identity.models import User

    existing = User(
        email="victim@example.uz",
        full_name="Victim User",
        google_sub="google-sub-original-owner",
        roles=[UserRole.LEARNER.value],
    )
    db_session.add(existing)
    await db_session.commit()

    monkeypatch.setattr(
        "app.modules.identity.router.httpx.AsyncClient",
        _make_fake_google_client(
            {
                "sub": "google-sub-different-attacker",
                "email": "victim@example.uz",
                "email_verified": True,
                "name": "Different Account",
            }
        ),
    )

    state = await _get_valid_oauth_state(client)
    cb = await client.get(f"/v1/auth/google/callback?code=ok&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert "error=google_account_conflict" in cb.headers["location"]

    # Ensure existing user's google_sub was NOT overwritten
    await db_session.refresh(existing)
    assert existing.google_sub == "google-sub-original-owner"


def test_all_alembic_revision_ids_fit_varchar_32():
    from alembic.script import ScriptDirectory

    core_api_root = Path(__file__).resolve().parent.parent
    alembic_cfg = AlembicConfig(str(core_api_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(core_api_root / "alembic"))

    script_dir = ScriptDirectory.from_config(alembic_cfg)
    revisions = list(script_dir.walk_revisions())
    assert len(revisions) >= 2
    for rev in revisions:
        assert len(rev.revision) <= 32, f"Revision ID '{rev.revision}' exceeds VARCHAR(32): len={len(rev.revision)}"
        if isinstance(rev.down_revision, str):
            assert len(rev.down_revision) <= 32, f"down_revision '{rev.down_revision}' exceeds VARCHAR(32)"


@pytest.mark.asyncio
async def test_google_oauth_unverified_email_not_saved_no_squatting(
    db_session: AsyncSession,
):
    svc = IdentityService(db_session)

    # Attacker tries to squat an unverified email
    squatter = await svc.login_with_google_userinfo(
        sub="google-sub-squatter-1",
        email="real.owner@example.uz",
        email_verified=False,
        full_name="Squatter",
    )
    await db_session.commit()
    assert squatter.user.email is None

    # Legitimate owner with verified email signs up with a different sub -> succeeds (no conflict!)
    real_owner = await svc.login_with_google_userinfo(
        sub="google-sub-real-owner-1",
        email="real.owner@example.uz",
        email_verified=True,
        full_name="Real Owner",
    )
    await db_session.commit()
    assert real_owner.user.email == "real.owner@example.uz"
    assert real_owner.user.id != squatter.user.id


@pytest.mark.asyncio
async def test_google_oauth_missing_or_mismatched_nonce_cookie_rejected(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(
        "app.modules.identity.router.httpx.AsyncClient",
        _make_fake_google_client(
            {
                "sub": "google-sub-cookie-check",
                "email": "cookie.check@example.uz",
                "email_verified": True,
                "name": "Cookie Check",
            }
        ),
    )

    # 1. Missing sw_oauth_nonce cookie
    state1 = await _get_valid_oauth_state(client)
    client.cookies.clear()
    cb_missing = await client.get(f"/v1/auth/google/callback?code=ok&state={state1}", follow_redirects=False)
    assert cb_missing.status_code == 302
    assert "error=invalid_oauth_state" in cb_missing.headers["location"]

    # 2. Mismatched sw_oauth_nonce cookie
    state2 = await _get_valid_oauth_state(client)
    client.cookies.set("sw_oauth_nonce", "wrong-nonce-value")
    cb_mismatch = await client.get(f"/v1/auth/google/callback?code=ok&state={state2}", follow_redirects=False)
    assert cb_mismatch.status_code == 302
    assert "error=invalid_oauth_state" in cb_mismatch.headers["location"]


@pytest.mark.asyncio
async def test_google_oauth_state_single_use_replay_rejected(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(
        "app.modules.identity.router.httpx.AsyncClient",
        _make_fake_google_client(
            {
                "sub": "google-sub-replay-check",
                "email": "replay.check@example.uz",
                "email_verified": True,
                "name": "Replay Check",
            }
        ),
    )

    state = await _get_valid_oauth_state(client)
    saved_nonce = client.cookies.get("sw_oauth_nonce")
    assert saved_nonce

    # First callback succeeds
    cb1 = await client.get(f"/v1/auth/google/callback?code=ok&state={state}", follow_redirects=False)
    assert cb1.status_code == 302
    assert "access_token=" in cb1.headers["location"]

    # Replay with exact same state + nonce cookie MUST fail
    client.cookies.set("sw_oauth_nonce", saved_nonce)
    cb2 = await client.get(f"/v1/auth/google/callback?code=ok&state={state}", follow_redirects=False)
    assert cb2.status_code == 302
    assert "error=invalid_oauth_state" in cb2.headers["location"]


@pytest.mark.asyncio
async def test_google_oauth_expired_state_rejected(
    client: httpx.AsyncClient,
):
    import base64
    import json
    import time
    from app.modules.identity.router import _sign_oauth_state

    expired_payload = {
        "nonce": "expired-nonce-123",
        "exp": int(time.time()) - 60,
        "age_confirmed": True,
        "terms_and_ai_consent": True,
        "consent_version": "v1.0",
    }
    raw = json.dumps(expired_payload, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    expired_state = f"{b64}.{_sign_oauth_state(b64)}"

    client.cookies.set("sw_oauth_nonce", "expired-nonce-123")
    cb = await client.get(f"/v1/auth/google/callback?code=ok&state={expired_state}", follow_redirects=False)
    assert cb.status_code == 302
    assert "error=invalid_oauth_state" in cb.headers["location"]
