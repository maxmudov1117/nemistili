"""Tests for real speaking minutes quotas, 6-min cap metadata, top-up bonus minutes, writing/placement limits, and real AIRequestLog telemetry."""

from __future__ import annotations

import uuid
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.modules.analytics_events.schemas import AIRequestLogCreate
from app.modules.analytics_events.service import AnalyticsService
from app.modules.billing.models import ManualPaymentReceipt, Plan, Subscription
from app.modules.billing.quota import deduct_speaking_overflow_bonus
from app.modules.billing.service import BillingService
from app.modules.identity.models import User, UserRole
from app.modules.practice.models import DailySpeakingSession, LiveAttemptResult, PlacementSession
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_speaking_quota_topup_bonus_and_overflow_deduction(
    client: AsyncClient,
    db_session: AsyncSession,
):
    uid_str, token = await create_user_and_token(db_session, phone="+998907775501", full_name="Quota Learner")
    admin_str, admin_token = await create_user_and_token(
        db_session,
        phone="+998907775502",
        full_name="Quota Admin",
        roles=[UserRole.SUPER_ADMIN],
    )
    uid = uuid.UUID(uid_str)
    headers = {"Authorization": f"Bearer {token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Check initial Freemium quota (5 min speaking, 2 writing, 1 placement, 1 mock speaking)
    q0 = await client.get("/v1/billing/quota", headers=headers)
    assert q0.status_code == 200
    assert q0.json()["speaking_plan_limit_min"] == 5
    assert q0.json()["speaking_total_remaining_min"] == 5.0
    assert q0.json()["writing_limit"] == 2
    assert q0.json()["placement_limit"] == 1
    assert q0.json()["mock_speaking_limit"] == 1
    assert q0.json()["max_call_sec"] == 360

    # 2. Exhaust Freemium 5 minutes (300 sec)
    old_sess = DailySpeakingSession(
        user_id=uid,
        persona_id="max-barista",
        mission_id="m1",
        status="completed",
        duration_sec=300,
    )
    db_session.add(old_sess)
    await db_session.commit()

    blocked = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "max-barista", "force_new": True},
        headers=headers,
    )
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "SPEAKING_QUOTA_EXCEEDED"

    # 3. Approve topup-60 manual receipt -> adds 60 bonus_minutes WITHOUT overwriting subscription
    topup_plan = (
        await db_session.execute(select(Plan).where(Plan.code == "topup-60"))
    ).scalar_one()
    rcpt = ManualPaymentReceipt(
        user_id=uid,
        plan_id=topup_plan.id,
        amount_tiyin=topup_plan.price_tiyin,
        card_number_snapshot="8600000000000000",
        receipt_object_key="receipts/test-topup.jpg",
        receipt_content_type="image/jpeg",
        file_sha256="a" * 64,
        payment_reference_code="SW-TESTTOP1",
        status="pending",
    )
    db_session.add(rcpt)
    await db_session.commit()

    app_resp = await client.post(f"/v1/admin/receipts/{rcpt.id}/approve", headers=admin_headers)
    assert app_resp.status_code == 200

    q1 = await client.get("/v1/billing/quota", headers=headers)
    assert q1.status_code == 200
    assert q1.json()["bonus_minutes"] == 60
    assert q1.json()["speaking_total_remaining_min"] == 60.0

    # User can now start a new Daily Speaking session again!
    unlocked = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "max-barista", "force_new": True},
        headers=headers,
    )
    assert unlocked.status_code == 201
    new_sid = uuid.UUID(unlocked.json()["session_id"])

    # 4. Simulate 125 sec call -> overflows plan quota by 125 sec -> deducts ceil(125/60)=3 bonus mins
    new_sess = (
        await db_session.execute(select(DailySpeakingSession).where(DailySpeakingSession.id == new_sid))
    ).scalar_one()
    new_sess.duration_sec = 125
    user_obj = (await db_session.execute(select(User).where(User.id == uid))).scalar_one()
    deducted = await deduct_speaking_overflow_bonus(db_session, user_obj, 125)
    await db_session.commit()
    assert deducted == 3
    assert user_obj.bonus_minutes == 57

    # 5. Real AIRequestLog telemetry appears in Admin Sessions with is_real_telemetry=True
    await AnalyticsService(db_session).log_ai_request(
        uid,
        AIRequestLogCreate(
            trace_id=f"live:{new_sid}",
            module_code="daily_speaking",
            model_name="models/gemini-2.5-flash-native-audio-latest",
            prompt_version="live_v2",
            latency_ms=125_000,
            input_tokens=4200,
            output_tokens=1600,
            estimated_cost_tiyin=40_704,
            status="success",
        ),
    )
    await db_session.commit()

    detail = await client.get(f"/v1/admin/sessions/{new_sid}", headers=admin_headers)
    assert detail.status_code == 200
    cost = detail.json()["cost"]
    assert cost["is_real_telemetry"] is True
    assert cost["input_tokens"] == 4200
    assert cost["output_tokens"] == 1600


@pytest.mark.asyncio
async def test_writing_and_placement_freemium_quotas(
    client: AsyncClient,
    db_session: AsyncSession,
):
    uid_str, token = await create_user_and_token(db_session, phone="+998907775509", full_name="Limit Tester")
    uid = uuid.UUID(uid_str)
    headers = {"Authorization": f"Bearer {token}"}

    # Add 2 writing results (Freemium monthly limit = 2)
    for i in range(2):
        db_session.add(
            LiveAttemptResult(
                user_id=uid,
                result_id=f"schr-limit-{i}-{uid_str[:6]}",
                module="schreiben",
                target_level="B1",
                locale="uz",
                result_json={"score_total": 75},
            )
        )
    # Add 1 completed placement session (Freemium limit = 1)
    db_session.add(
        PlacementSession(
            user_id=uid,
            variant_code="A",
            status="completed",
            estimated_cefr="B1",
        )
    )
    await db_session.commit()

    wr = await client.post(
        "/v1/practice/schreiben/evaluate",
        json={"prompt_id": "p1", "prompt_text": "Test prompt", "text": "Hallo Anna, wie geht es dir?", "level": "B1", "locale": "uz"},
        headers=headers,
    )
    assert wr.status_code == 429
    assert wr.json()["code"] == "WRITING_QUOTA_EXCEEDED"

    pl = await client.post(
        "/v1/practice/placement/sessions",
        json={"self_reported_goal": "B1", "force_new": True},
        headers=headers,
    )
    assert pl.status_code == 429
    assert pl.json()["code"] == "PLACEMENT_QUOTA_EXCEEDED"


@pytest.mark.asyncio
async def test_ai_endpoints_require_auth_and_mock_speaking_quota(
    client: AsyncClient,
    db_session: AsyncSession,
):
    # Unauthenticated calls must be rejected with 401
    r_sch = await client.post(
        "/v1/practice/schreiben/evaluate",
        json={"prompt_id": "p1", "prompt_text": "Test", "text": "Hallo!", "level": "B1", "locale": "uz"},
    )
    assert r_sch.status_code == 401
    r_rep = await client.post(
        "/v1/practice/sprechen/reply",
        json={"level": "B1", "mode": "exam", "phase": "teil_1", "history": [], "user_text": "Hallo", "locale": "uz"},
    )
    assert r_rep.status_code == 401
    r_ev = await client.post(
        "/v1/practice/sprechen/evaluate",
        json={"level": "B1", "transcript": [{"speaker": "user", "text": "Hallo", "timestamp_sec": 0}], "locale": "uz"},
    )
    assert r_ev.status_code == 401

    # Freemium user with 1 completed Sprechen mock is blocked on both reply & evaluate
    uid_str, token = await create_user_and_token(db_session, phone="+998907775599", full_name="Mock Limit User")
    uid = uuid.UUID(uid_str)
    headers = {"Authorization": f"Bearer {token}"}
    db_session.add(
        LiveAttemptResult(
            user_id=uid,
            result_id=f"sp-mock-1-{uid_str[:6]}",
            module="sprechen",
            target_level="B1",
            locale="uz",
            result_json={"score_total": 70},
        )
    )
    await db_session.commit()

    blocked_rep = await client.post(
        "/v1/practice/sprechen/reply",
        json={"level": "B1", "mode": "exam", "phase": "teil_1", "history": [], "user_text": "Hallo", "locale": "uz"},
        headers=headers,
    )
    assert blocked_rep.status_code == 429
    assert blocked_rep.json()["code"] == "SPEAKING_MOCK_QUOTA_EXCEEDED"

    blocked_ev = await client.post(
        "/v1/practice/sprechen/evaluate",
        json={"level": "B1", "transcript": [{"speaker": "user", "text": "Hallo", "timestamp_sec": 0}], "locale": "uz"},
        headers=headers,
    )
    assert blocked_ev.status_code == 429
    assert blocked_ev.json()["code"] == "SPEAKING_MOCK_QUOTA_EXCEEDED"


@pytest.mark.asyncio
async def test_expired_subscription_reverts_to_freemium_automatically(
    client: AsyncClient,
    db_session: AsyncSession,
):
    uid_str, token = await create_user_and_token(
        db_session,
        phone="+998907775515",
        full_name="Expiry Learner",
    )
    uid = uuid.UUID(uid_str)
    headers = {"Authorization": f"Bearer {token}"}

    user_obj = (await db_session.execute(select(User).where(User.id == uid))).scalar_one()
    user_obj.bonus_minutes = 15

    standart_plan = (
        await db_session.execute(select(Plan).where(Plan.code == "standart"))
    ).scalar_one()
    sub = await BillingService(db_session).assign_plan_to_user(uid, standart_plan.id, duration_days=30)
    assert sub is not None
    await db_session.commit()

    # Active Standart subscription exposes period metadata and Standart limits
    q_active = await client.get("/v1/billing/quota", headers=headers)
    assert q_active.status_code == 200
    data_active = q_active.json()
    assert data_active["plan_code"] == "standart"
    assert data_active["speaking_plan_limit_min"] == 90
    assert data_active["writing_limit"] == 30
    assert data_active["current_period_end"] is not None
    assert data_active["days_remaining"] >= 29
    assert data_active["bonus_minutes"] == 15

    # Backdate current_period_end past now so subscription has expired
    sub_row = (
        await db_session.execute(select(Subscription).where(Subscription.id == sub.id))
    ).scalar_one()
    sub_row.current_period_end = utcnow() - timedelta(hours=1)
    await db_session.commit()

    # Quota endpoint automatically reverts to Freemium while preserving bonus_minutes
    q_expired = await client.get("/v1/billing/quota", headers=headers)
    assert q_expired.status_code == 200
    data_expired = q_expired.json()
    assert data_expired["plan_code"] == "freemium"
    assert data_expired["speaking_plan_limit_min"] == 5
    assert data_expired["writing_limit"] == 2
    assert data_expired["placement_limit"] == 1
    assert data_expired["current_period_end"] is None
    assert data_expired["days_remaining"] is None
    assert data_expired["bonus_minutes"] == 15

    # Subscription status in DB is updated to expired
    await db_session.refresh(sub_row)
    assert sub_row.status == "expired"

    # Dashboard active_plan also reflects Freemium
    dash = await client.get("/v1/practice/dashboard", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["active_plan"]["code"] == "freemium"
