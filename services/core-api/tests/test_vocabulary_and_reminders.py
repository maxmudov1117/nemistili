"""Tests for Vocabulary/Flashcards auto-sync & spaced repetition, and deduplicated Telegram reminders."""

from __future__ import annotations

import uuid
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.modules.billing.models import Plan, Subscription
from app.modules.billing.service import BillingService
from app.modules.identity.models import User, UserRole
from app.modules.practice.models import DailySpeakingSession, DailySpeakingTurn
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_vocabulary_auto_sync_and_spaced_repetition(
    client: AsyncClient,
    db_session: AsyncSession,
):
    uid_str, token = await create_user_and_token(
        db_session,
        phone="+998908881101",
        full_name="Vocab Learner",
    )
    uid = uuid.UUID(uid_str)
    headers = {"Authorization": f"Bearer {token}"}

    # Seed DailySpeakingSession with saved phrase + mistake turn
    sess = DailySpeakingSession(
        user_id=uid,
        persona_id="max-barista",
        mission_id="m1",
        status="completed",
        learner_level="B1",
        saved_phrases_json=[{"de": "Könnte ich bitte zahlen?", "uz": "Hisobni bersangiz bo‘ladimi?"}],
    )
    db_session.add(sess)
    await db_session.flush()

    turn = DailySpeakingTurn(
        session_id=sess.id,
        user_id=uid,
        turn_index=1,
        learner_text_de="Ich bin gegangen gestern ins Kino",
        persona_reply_de="Oh, cool! Welchen Film hast du gesehen?",
        is_natural=False,
        corrected_de="Ich bin gestern ins Kino gegangen.",
        explanation_text="Fe’l (gegangen) gap oxirida turadi.",
        issue_tag="word_order",
    )
    db_session.add(turn)
    await db_session.commit()

    # 1. Auto-sync pulls both mistake & phrase
    r1 = await client.get("/v1/practice/vocabulary", headers=headers)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["stats"]["total"] == 2
    assert d1["stats"]["mistakes_count"] == 1
    assert d1["stats"]["phrases_count"] == 1

    # 2. Second fetch does NOT create duplicates
    r2 = await client.get("/v1/practice/vocabulary", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["stats"]["total"] == 2

    # 3. Create custom card
    rc = await client.post(
        "/v1/practice/vocabulary",
        json={
            "front_de": "sich auf etwas freuen",
            "back_de": "biror narsadan xursand bo‘lib kutmoq",
            "explanation_uz": "auf + Akkusativ",
            "cefr_level": "B1",
        },
        headers=headers,
    )
    assert rc.status_code == 201
    custom_id = rc.json()["id"]

    # 4. Review card as known 4 times -> 5-step Leitner SRS (1d -> 3d -> 7d -> 14d mastered -> 30d)
    for expected_count, expected_mastered in [(1, False), (2, False), (3, False), (4, True), (5, True)]:
        rv = await client.post(
            f"/v1/practice/vocabulary/{custom_id}/review",
            json={"known": True},
            headers=headers,
        )
        assert rv.status_code == 200
        assert rv.json()["mastered"] is expected_mastered
        assert rv.json()["review_count"] == expected_count

    # 5. Delete custom card
    rd = await client.delete(f"/v1/practice/vocabulary/{custom_id}", headers=headers)
    assert rd.status_code == 204


@pytest.mark.asyncio
async def test_telegram_expiry_and_streak_reminders_deduplicated(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
):
    from app.modules.notifications.providers import TelegramBotNotificationAdapter

    sent_calls: list[tuple[str, str]] = []

    async def _fake_send(self, recipient: str, message: str) -> bool:
        sent_calls.append((recipient, message))
        return True

    monkeypatch.setattr(TelegramBotNotificationAdapter, "send", _fake_send)

    uid_str, _token = await create_user_and_token(
        db_session,
        phone="+998908882202",
        full_name="Reminder Learner",
    )
    _admin_str, admin_token = await create_user_and_token(
        db_session,
        phone="+998908882299",
        full_name="Reminder Admin",
        roles=[UserRole.SUPER_ADMIN],
    )
    uid = uuid.UUID(uid_str)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    user = (await db_session.execute(select(User).where(User.id == uid))).scalar_one()
    user.telegram_id = "123456789"

    standart_plan = (
        await db_session.execute(select(Plan).where(Plan.code == "standart"))
    ).scalar_one()
    sub = await BillingService(db_session).assign_plan_to_user(uid, standart_plan.id, duration_days=30)
    assert sub is not None
    sub_row = (await db_session.execute(select(Subscription).where(Subscription.id == sub.id))).scalar_one()
    sub_row.current_period_end = utcnow() + timedelta(days=2)

    # Yesterday's speaking session -> user should get daily streak reminder today
    sess = DailySpeakingSession(
        user_id=uid,
        persona_id="max-barista",
        mission_id="m1",
        status="completed",
        started_at=utcnow() - timedelta(days=2),
    )
    db_session.add(sess)
    await db_session.commit()

    # First run dispatches both expiry (<= 3 days) and streak reminders
    run1 = await client.post("/v1/admin/reminders/run", headers=admin_headers)
    assert run1.status_code == 200
    body1 = run1.json()
    assert body1["expiry_sent"] == 1
    assert body1["streak_sent"] == 1

    # Immediate second run deduplicates cleanly
    run2 = await client.post("/v1/admin/reminders/run", headers=admin_headers)
    assert run2.status_code == 200
    body2 = run2.json()
    assert body2["expiry_sent"] == 0
    assert body2["streak_sent"] == 0
