"""Regression tests for the blockers found in the 2026-12 project review."""

from __future__ import annotations

import inspect
import json
import logging
import uuid
from datetime import timedelta
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.analytics_events.models import AIRequestLog
from app.modules.identity.models import DeviceSession, User, UserRole
from app.modules.practice import live_ws
from app.modules.practice.models import DailySpeakingSession, LiveAttemptResult
from tests.conftest import create_user_and_token

PROD_SECRETS = {
    "APP_ENV": "production",
    "JWT_SECRET_KEY": "unit-test-only-" + "x" * 40,
    "OTP_MOCK_MODE": False,
    "TELEGRAM_BOT_TOKEN": "unit-test-bot-token",
    "S3_ACCESS_KEY": "unit-test-access",
    "S3_SECRET_KEY": "unit-test-secret",
}


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _get_user(db: AsyncSession, user_id: str) -> User:
    return (await db.execute(select(User).where(User.id == uuid.UUID(user_id)))).scalar_one()


def test_celery_worker_imports_tasks_and_routes_to_a_consumed_queue():
    from app.celery_app import celery_app

    celery_app.loader.import_default_modules()
    for entry in celery_app.conf.beat_schedule.values():
        assert entry["task"] in celery_app.tasks
    # The worker consumes only `high,default,low`; Celery's own default is `celery`.
    assert celery_app.conf.task_default_queue == "default"


def test_reminder_task_runs_twice_in_one_worker_process(monkeypatch: pytest.MonkeyPatch):
    """Each run has its own event loop, so pooled connections must not outlive it."""
    from app.modules.notifications import tasks

    calls: list[int] = []

    async def fake_run(db: AsyncSession) -> dict[str, int]:
        assert (await db.execute(select(1))).scalar_one() == 1
        calls.append(1)
        return {"sent": 0}

    disposed: list[int] = []
    engine = tasks.get_engine()
    original = type(engine).dispose

    async def spy(self, *args, **kwargs):
        disposed.append(1)
        await original(self, *args, **kwargs)

    monkeypatch.setattr(type(engine), "dispose", spy)
    monkeypatch.setattr(tasks, "run_daily_streak_reminders", fake_run)
    monkeypatch.setattr(tasks, "run_subscription_expiry_reminders", fake_run)
    assert tasks.task_run_daily_streak_reminders() == {"sent": 0}
    assert tasks.task_run_subscription_expiry_reminders() == {"sent": 0}
    assert len(calls) == 2 and len(disposed) == 2


@pytest.mark.asyncio
async def test_unverified_session_cannot_replace_2fa_secret(client: AsyncClient, db_session: AsyncSession):
    uid, token = await create_user_and_token(db_session, roles=[UserRole.SUPER_ADMIN])

    # First enrolment works and keeps the enrolling session verified.
    first = await client.post("/v1/auth/2fa/enable", headers=_h(token))
    assert first.status_code == 200
    assert (await client.get("/v1/admin/users", headers=_h(token))).status_code == 200

    # A different login that has not passed 2FA must not be able to rotate the secret.
    for session in (await db_session.execute(select(DeviceSession))).scalars():
        session.two_factor_verified = False
    await db_session.commit()
    before = (await _get_user(db_session, uid)).two_factor_secret_hash

    blocked = await client.post("/v1/auth/2fa/enable", headers=_h(token))
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "TWO_FA_REQUIRED"
    assert (await _get_user(db_session, uid)).two_factor_secret_hash == before

    # The real code still verifies, after which rotation is allowed.
    ok = await client.post(
        "/v1/auth/2fa/verify", headers=_h(token), json={"code": first.json()["recovery_code"]}
    )
    assert ok.status_code == 200
    assert (await client.post("/v1/auth/2fa/enable", headers=_h(token))).status_code == 200


@pytest.mark.asyncio
async def test_otp_attempt_limit_survives_request_rollback(client: AsyncClient):
    phone = "+998901234567"
    code = (await client.post("/v1/auth/otp/request", json={"phone": phone})).json()["debug_code"]
    bad = "111111" if code != "111111" else "222222"

    for _ in range(5):
        r = await client.post("/v1/auth/otp/verify", json={"phone": phone, "code": bad})
        assert r.json()["code"] == "OTP_INVALID"

    locked = await client.post("/v1/auth/otp/verify", json={"phone": phone, "code": code})
    assert locked.status_code == 429
    assert locked.json()["code"] == "OTP_MAX_ATTEMPTS"


def test_otp_mock_mode_is_off_by_default(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("OTP_MOCK_MODE", raising=False)
    assert Settings(_env_file=None).OTP_MOCK_MODE is False


def test_production_accepts_real_configuration():
    s = Settings(_env_file=None, **PROD_SECRETS)
    # Unconfigured payment providers are blank, never a publicly known secret.
    assert (s.PAYME_SECRET_KEY, s.CLICK_SECRET_KEY, s.UZUM_SECRET_KEY) == ("", "", "")


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("JWT_SECRET_KEY", "dev-insecure-secret-change-in-production-min-32-bytes"),
        ("JWT_SECRET_KEY", "short"),
        ("JWT_SECRET_KEY", "change-me-in-production-use-vault-64-bytes-random"),
        ("OTP_MOCK_MODE", True),
        ("TELEGRAM_BOT_TOKEN", "mock-telegram-bot-token"),
        ("TELEGRAM_BOT_TOKEN", ""),
        ("S3_SECRET_KEY", "minioadmin"),
    ],
)
def test_production_refuses_unsafe_defaults(field: str, value: object):
    with pytest.raises(ValidationError) as exc:
        Settings(_env_file=None, **{**PROD_SECRETS, field: value})
    assert field in str(exc.value)
    # The startup error must not print the other secrets.
    assert PROD_SECRETS["S3_ACCESS_KEY"] not in str(exc.value)


def test_webhook_with_unconfigured_secret_is_rejected(monkeypatch: pytest.MonkeyPatch):
    from app.modules.billing.providers import get_payment_provider

    monkeypatch.setattr(get_settings(), "PAYME_SECRET_KEY", "")
    adapter = get_payment_provider("payme")
    with pytest.raises(AppError) as exc:
        adapter.verify_signature(b"{}", adapter.compute_signature(b"{}"))
    assert exc.value.code == "WEBHOOK_NOT_CONFIGURED"


def test_secrets_are_redacted_and_httpx_request_logs_are_off():
    from app.core.logging import JSONFormatter, configure_logging

    configure_logging()
    assert not logging.getLogger("httpx").isEnabledFor(logging.INFO)

    tg = "123456789:" + "A" * 35
    record = logging.LogRecord(
        "x", logging.INFO, __file__, 1,
        "GET https://api.telegram.org/bot%s/getUpdates?key=%s", (tg, "gemini-secret-value"), None,
    )
    record.url = f"https://example.test/?key=gemini-secret-value&bot=bot{tg}"
    try:
        raise RuntimeError(f"failed: https://api.telegram.org/bot{tg}/x")
    except RuntimeError:
        import sys

        record.exc_info = sys.exc_info()
    out = JSONFormatter().format(record)
    assert tg not in out
    assert "gemini-secret-value" not in out
    json.loads(out)


@pytest.mark.asyncio
async def test_stt_keeps_key_out_of_url_and_records_cost(
    client: AsyncClient, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "test-gemini-key")
    _, token = await create_user_and_token(db_session)
    seen: dict = {}
    real_post = httpx.AsyncClient.post

    async def fake_post(self, url, **kwargs):
        if str(url).startswith("https://generativelanguage.googleapis.com/"):
            seen.update(url=str(url), params=kwargs.get("params"), headers=kwargs.get("headers"))
            return httpx.Response(
                200,
                json={
                    "candidates": [{"content": {"parts": [{"text": "Hallo"}]}}],
                    "usageMetadata": {"promptTokenCount": 120, "candidatesTokenCount": 12},
                },
            )
        return await real_post(self, url, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    r = await client.post(
        "/v1/practice/stt",
        files={"audio": ("a.mp4", b"\x00" * 512, "audio/mp4")},
        headers=_h(token),
    )
    assert r.status_code == 200, r.text
    assert "test-gemini-key" not in seen["url"] and not seen["params"]
    assert seen["headers"]["x-goog-api-key"] == "test-gemini-key"

    row = (await db_session.execute(select(AIRequestLog))).scalar_one()
    assert (row.module_code, row.input_tokens, row.output_tokens) == ("stt", 120, 12)


@pytest.mark.asyncio
async def test_stt_usage_does_not_consume_daily_exercise_limit(db_session: AsyncSession):
    from app.modules.analytics_events.schemas import AIRequestLogCreate
    from app.modules.analytics_events.service import AnalyticsService

    svc, uid = AnalyticsService(db_session), uuid.uuid4()
    for module in ("stt", "schreiben"):
        await svc.log_ai_request(
            uid,
            AIRequestLogCreate(
                trace_id="t", module_code=module, model_name="m", prompt_version="v", latency_ms=1
            ),
        )
    assert await svc.get_user_today_ai_requests(uid) == 1


@pytest.mark.asyncio
async def test_freemium_subscription_does_not_reset_quota(client: AsyncClient, db_session: AsyncSession):
    uid, token = await create_user_and_token(db_session)
    past = utcnow() - timedelta(hours=1)
    db_session.add(
        DailySpeakingSession(
            user_id=uuid.UUID(uid), persona_id="max-barista", mission_id="m1",
            status="completed", duration_sec=100_000, started_at=past,
        )
    )
    db_session.add(
        LiveAttemptResult(
            user_id=uuid.UUID(uid), result_id="w0", module="schreiben",
            target_level="B1", locale="uz", result_json={}, created_at=past,
        )
    )
    await db_session.commit()

    before = (await client.get("/v1/billing/quota", headers=_h(token))).json()
    assert before["speaking_total_remaining_min"] == 0 and before["writing_used"] == 1
    r = await client.post(
        "/v1/billing/subscriptions", headers=_h(token), json={"plan_code": "freemium", "provider": "payme"}
    )
    assert r.status_code == 201
    after = (await client.get("/v1/billing/quota", headers=_h(token))).json()
    assert after["speaking_total_remaining_min"] == 0
    assert after["writing_used"] == 1


@pytest.mark.asyncio
async def test_learner_cannot_forge_ai_cost(client: AsyncClient, db_session: AsyncSession):
    body = {
        "trace_id": "x", "module_code": "x", "model_name": "x", "prompt_version": "x",
        "latency_ms": 1, "estimated_cost_tiyin": 2_000_000_000,
    }
    _, learner = await create_user_and_token(db_session)
    denied = await client.post("/v1/analytics/ai-requests", headers=_h(learner), json=body)
    assert denied.status_code == 403
    assert (await db_session.execute(select(func.count(AIRequestLog.id)))).scalar_one() == 0

    _, admin = await create_user_and_token(db_session, phone="+998901110099", roles=[UserRole.SUPER_ADMIN])
    assert (await client.post("/v1/analytics/ai-requests", headers=_h(admin), json=body)).status_code == 201


@pytest.mark.asyncio
async def test_live_result_is_visible_only_to_owner(client: AsyncClient, db_session: AsyncSession):
    uid, owner = await create_user_and_token(db_session)
    _, other = await create_user_and_token(db_session, phone="+998901110001")
    _, admin = await create_user_and_token(db_session, phone="+998901110002", roles=[UserRole.SUPER_ADMIN])
    for rid, user_id in (("r-owned", uuid.UUID(uid)), ("r-legacy", None)):
        db_session.add(
            LiveAttemptResult(
                user_id=user_id, result_id=rid, module="schreiben",
                target_level="B1", locale="uz", result_json={"id": rid},
            )
        )
    await db_session.commit()

    assert (await client.get("/v1/attempts/r-owned")).status_code == 401
    assert (await client.get("/v1/attempts/r-owned", headers=_h(owner))).status_code == 200
    # Same answer as a missing id (also for legacy rows), so ids cannot be probed.
    assert (await client.get("/v1/attempts/r-owned", headers=_h(other))).status_code == 404
    assert (await client.get("/v1/attempts/r-legacy", headers=_h(owner))).status_code == 404
    assert (await client.get("/v1/attempts/r-legacy", headers=_h(admin))).status_code == 200


@pytest.fixture
def live_upstream(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    """Any attempt to open the paid Gemini socket is recorded, then fails."""
    import websockets

    connect = MagicMock(side_effect=RuntimeError("upstream must not be reached"))
    monkeypatch.setattr(websockets, "connect", connect)
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "test-gemini-key")
    return connect


async def _open_call(db: AsyncSession, token: str, session_id: uuid.UUID) -> MagicMock:
    ws = MagicMock()
    ws.accept, ws.close, ws.send_json = AsyncMock(), AsyncMock(), AsyncMock()
    await live_ws.handle_daily_live_websocket(ws, session_id=session_id, token=token, locale="uz", db=db)
    return ws


async def _live_session(db: AsyncSession, uid: str) -> uuid.UUID:
    row = DailySpeakingSession(user_id=uuid.UUID(uid), persona_id="max-barista", mission_id="max-wrong-coffee")
    db.add(row)
    await db.commit()
    return row.id


@pytest.mark.asyncio
async def test_live_call_allowed_for_valid_user(db_session: AsyncSession, live_upstream: MagicMock):
    uid, token = await create_user_and_token(db_session)
    sid = await _live_session(db_session, uid)
    await _open_call(db_session, token, sid)
    live_upstream.assert_called_once()
    # The slot is released even though the call failed.
    await _open_call(db_session, token, sid)
    assert live_upstream.call_count == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("case", ["revoked", "inactive", "minor", "budget", "kill_switch", "parallel"])
async def test_live_call_is_refused(
    db_session: AsyncSession, live_upstream: MagicMock, monkeypatch: pytest.MonkeyPatch, case: str
):
    uid, token = await create_user_and_token(db_session)
    sid = await _live_session(db_session, uid)
    user = await _get_user(db_session, uid)
    expected = {"revoked": 4401, "inactive": 4401, "minor": 4403}.get(case, 1013)

    if case == "revoked":
        for s in (await db_session.execute(select(DeviceSession))).scalars():
            s.revoked_at = utcnow()
    elif case == "inactive":
        user.is_active = False
    elif case == "minor":
        user.requires_parental_consent, user.parental_consent_granted = True, False
    elif case == "budget":
        db_session.add(
            AIRequestLog(
                trace_id="t", pseudonym_id="p", module_code="x", model_name="m",
                prompt_version="v", latency_ms=1, estimated_cost_tiyin=2_000_000_000, status="success",
            )
        )
    elif case == "kill_switch":
        from app.modules.admin_cms.service import AdminCMSService

        real = AdminCMSService.get_ai_controls

        async def paused(self):
            controls = await real(self)
            controls.free_tier_kill_switch = True
            return controls

        monkeypatch.setattr(AdminCMSService, "get_ai_controls", paused)
    elif case == "parallel":
        monkeypatch.setattr(live_ws, "_active_live_users", {uuid.UUID(uid)})
    await db_session.commit()

    ws = await _open_call(db_session, token, sid)
    live_upstream.assert_not_called()
    assert ws.close.call_args.kwargs["code"] == expected


def test_bilingual_tts_sends_key_in_header():
    from app.modules.practice import tts_helper

    assert "?key=" not in inspect.getsource(tts_helper.synthesize_gemini_bilingual_tts)


@pytest.mark.asyncio
@pytest.mark.parametrize("role", [UserRole.SUPPORT, UserRole.RATER])
async def test_staff_read_learner_results_only_with_verified_2fa(
    client: AsyncClient, db_session: AsyncSession, role: UserRole
):
    learner_id, _ = await create_user_and_token(db_session)
    staff_id, staff = await create_user_and_token(db_session, phone="+998901110003", roles=[role])
    for rid, owner in (("r-learner", learner_id), ("r-own", staff_id)):
        db_session.add(
            LiveAttemptResult(
                user_id=uuid.UUID(owner), result_id=rid, module="schreiben",
                target_level="B1", locale="uz", result_json={"id": rid},
            )
        )
    await db_session.commit()

    # Without 2FA: own result only, and no hint whether another id exists.
    assert (await client.get("/v1/attempts/r-own", headers=_h(staff))).status_code == 200
    for rid in ("r-learner", "missing"):
        denied = await client.get(f"/v1/attempts/{rid}", headers=_h(staff))
        assert (denied.status_code, denied.json()["code"]) == (403, "TWO_FA_REQUIRED")

    assert (await client.post("/v1/auth/2fa/enable", headers=_h(staff))).status_code == 200
    assert (await client.get("/v1/attempts/r-learner", headers=_h(staff))).status_code == 200
    assert (await client.get("/v1/attempts/missing", headers=_h(staff))).status_code == 404

    # A login that has not passed 2FA loses access again.
    for session in (await db_session.execute(select(DeviceSession))).scalars():
        session.two_factor_verified = False
    await db_session.commit()
    assert (await client.get("/v1/attempts/r-learner", headers=_h(staff))).status_code == 403


@pytest.mark.asyncio
async def test_other_staff_roles_cannot_read_learner_results(client: AsyncClient, db_session: AsyncSession):
    learner_id, _ = await create_user_and_token(db_session)
    _, teacher = await create_user_and_token(db_session, phone="+998901110004", roles=[UserRole.TEACHER])
    db_session.add(
        LiveAttemptResult(
            user_id=uuid.UUID(learner_id), result_id="r-learner", module="schreiben",
            target_level="B1", locale="uz", result_json={},
        )
    )
    await db_session.commit()
    assert (await client.get("/v1/attempts/r-learner", headers=_h(teacher))).status_code == 404
