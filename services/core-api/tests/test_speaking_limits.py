"""Free mock replies are bounded, and the out-of-minutes message matches the plan."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.analytics_events.schemas import AIRequestLogCreate
from app.modules.analytics_events.service import AnalyticsService
from app.modules.practice import live_ai
from app.modules.practice.models import DailySpeakingSession
from tests.conftest import create_user_and_token
from tests.test_billing_fairness import _h, _pay


# ── Free mock replies ────────────────────────────────────────────────────


@pytest.fixture
def fake_examiner(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake(**kwargs):
        await AnalyticsService(kwargs["db"]).log_ai_request(
            kwargs["user_id"],
            AIRequestLogCreate(
                trace_id="t", module_code=kwargs["module_code"], model_name="m", prompt_version="v", latency_ms=1
            ),
        )
        return {"examiner_text_de": "Ja?", "hint": None, "next_phase": "teil_1"}

    monkeypatch.setattr(live_ai, "call_gemini_json", fake)


@pytest.mark.asyncio
async def test_free_mock_replies_are_limited_but_can_still_be_graded(
    client: AsyncClient, db_session: AsyncSession, fake_examiner: None
):
    _, token = await create_user_and_token(db_session)
    codes = []
    for _ in range(17):
        r = await client.post("/v1/practice/sprechen/reply", headers=_h(token), json={"user_text": "Hallo"})
        codes.append(r.status_code)
    assert codes == [200] * 15 + [429] * 2
    assert r.json()["code"] == "SPEAKING_MOCK_REPLY_LIMIT"

    graded = await client.post(
        "/v1/practice/sprechen/evaluate", headers=_h(token),
        json={"transcript": [{"speaker": "user", "text": "Hallo", "timestamp_sec": 1}]},
    )
    assert graded.status_code == 200, graded.text


@pytest.mark.asyncio
async def test_paid_mock_replies_are_not_limited(
    client: AsyncClient, db_session: AsyncSession, fake_examiner: None
):
    uid, token = await create_user_and_token(db_session)
    await _pay(db_session, uuid.UUID(uid), "standart")
    for _ in range(17):
        r = await client.post("/v1/practice/sprechen/reply", headers=_h(token), json={"user_text": "Hallo"})
        assert r.status_code == 200


# ── Message when minutes run out ─────────────────────────────────────────


@pytest.mark.asyncio
@pytest.mark.parametrize("paid", [True, False])
async def test_minutes_used_up_message_matches_plan(client: AsyncClient, db_session: AsyncSession, paid: bool):
    uid_str, token = await create_user_and_token(db_session)
    uid = uuid.UUID(uid_str)
    if paid:
        await _pay(db_session, uid, "standart")
    db_session.add(
        DailySpeakingSession(
            user_id=uid, persona_id="max-barista", mission_id="m1", status="completed", duration_sec=5400
        )
    )
    await db_session.commit()

    r = await client.post(
        "/v1/practice/daily-speaking/sessions", headers=_h(token), json={"persona_id": "max-barista"}
    )
    assert r.status_code == 429
    assert ("bepul" in r.json()["message"]) is (not paid)
    assert "Kuymas +60 daqiqa" in r.json()["message"]
