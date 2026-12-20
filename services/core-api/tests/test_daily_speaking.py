"""Integration & security tests for Daily Sprechen ('Gaplashish' - ADR-002)."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.learning_plan.models import SkillState
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_daily_speaking_requires_authentication(client: AsyncClient):
    fake_id = uuid.uuid4()
    r1 = await client.get("/v1/practice/daily-speaking/personas")
    r2 = await client.post("/v1/practice/daily-speaking/sessions", json={"persona_id": "max-barista"})
    r3 = await client.get(f"/v1/practice/daily-speaking/sessions/{fake_id}")
    r4 = await client.post(
        f"/v1/practice/daily-speaking/sessions/{fake_id}/turn",
        json={"learner_text": "Hallo Max!"},
    )
    r5 = await client.post(
        f"/v1/practice/daily-speaking/sessions/{fake_id}/complete",
        json={"duration_sec": 30},
    )
    for resp in (r1, r2, r3, r4, r5):
        assert resp.status_code == 401


@pytest.mark.asyncio
async def test_daily_speaking_idor_protection(client: AsyncClient, db_session: AsyncSession):
    _, owner_token = await create_user_and_token(db_session, phone="+998905550001", full_name="Owner")
    _, attacker_token = await create_user_and_token(db_session, phone="+998905550002", full_name="Attacker")
    owner_h = {"Authorization": f"Bearer {owner_token}"}
    att_h = {"Authorization": f"Bearer {attacker_token}"}

    created = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "max-barista", "locale": "uz"},
        headers=owner_h,
    )
    assert created.status_code == 201
    sid = created.json()["session_id"]

    assert (await client.get(f"/v1/practice/daily-speaking/sessions/{sid}", headers=att_h)).status_code == 403
    assert (
        await client.post(
            f"/v1/practice/daily-speaking/sessions/{sid}/turn",
            json={"learner_text": "Ich möchte einen Kaffee."},
            headers=att_h,
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/v1/practice/daily-speaking/sessions/{sid}/complete",
            json={"duration_sec": 45},
            headers=att_h,
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_daily_speaking_8_personas_full_conversation_and_dashboard_sync(
    client: AsyncClient, db_session: AsyncSession
):
    uid_str, token = await create_user_and_token(db_session, phone="+998905550003", full_name="Behruz")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Verify all 8 personas and 2 missions (3 goals each)
    overview_resp = await client.get("/v1/practice/daily-speaking/personas?locale=uz", headers=headers)
    assert overview_resp.status_code == 200
    overview = overview_resp.json()
    persona_ids = [p["id"] for p in overview["personas"]]
    assert persona_ids == [
        "max-barista",
        "oma-helga",
        "frau-weber",
        "dr-klein",
        "jana-studentin",
        "lukas-startup",
        "herr-schneider",
        "jonas-debate",
    ]
    for p in overview["personas"]:
        assert len(p["missions"]) == 2
        for m in p["missions"]:
            assert len(m["goals"]) == 3

    # 2. Start conversation with Max (wrong-coffee mission)
    sess_resp = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "max-barista", "mission_id": "max-wrong-coffee", "locale": "uz"},
        headers=headers,
    )
    assert sess_resp.status_code == 201
    sess = sess_resp.json()
    sid = sess["session_id"]
    assert len(sess["rescue_redemittel"]) == 3

    # 3. Send 4 turns (including error turn + natural turn) -> must NOT hit per-request free_daily_limit=3
    turns_inputs = [
        "ich bin gegangen gestern ins cafe und möchte einen cappuccino",  # catches Perfekt + capitalization error
        "Entschuldigung, ich glaube, das ist leider nicht meine Bestellung.",
        "Könnte ich bitte jetzt mit Karte zahlen? Danke und tschüss!",
        "Schönen Tag noch, bis zum nächsten Mal!",
    ]
    latest_state = sess
    for idx, utt in enumerate(turns_inputs, start=1):
        tr = await client.post(
            f"/v1/practice/daily-speaking/sessions/{sid}/turn",
            json={"learner_text": utt, "duration_sec": idx * 25, "locale": "uz"},
            headers=headers,
        )
        assert tr.status_code == 200, f"Turn {idx} failed: {tr.text}"
        latest_state = tr.json()
        assert latest_state["turn_count"] == idx
        assert len(latest_state["rescue_redemittel"]) == 3
        last_turn = latest_state["turns"][-1]
        assert last_turn["persona_reply_de"]
        assert last_turn["micro_feedback"]["corrected_de"]
        assert last_turn["micro_feedback"]["explanation"]

    # Turn 1 must have triggered micro-feedback correction (not natural)
    assert latest_state["turns"][0]["micro_feedback"]["is_natural"] is False
    # Turn 2 must be natural + provide B2 upgrade
    assert latest_state["turns"][1]["micro_feedback"]["is_natural"] is True
    assert latest_state["turns"][1]["micro_feedback"]["b2_upgrade_de"]
    assert sorted(latest_state["completed_goals"]) == [0, 1, 2]

    # 4. Complete session -> updates streak, saved phrases, SkillState, and Dashboard
    comp = await client.post(
        f"/v1/practice/daily-speaking/sessions/{sid}/complete",
        json={"duration_sec": 120, "locale": "uz"},
        headers=headers,
    )
    assert comp.status_code == 200
    done_state = comp.json()
    assert done_state["status"] == "completed"
    summary = done_state["summary"]
    assert summary["turns_completed"] == 4
    assert summary["goals_completed_count"] == 3
    assert summary["streak_days"] >= 1
    assert len(summary["saved_phrases"]) >= 1
    assert "Taxminiy baho" in summary["disclaimer_uz"]

    # SkillState persisted
    skill_rows = (
        await db_session.execute(select(SkillState).where(SkillState.user_id == uuid.UUID(uid_str)))
    ).scalars().all()
    assert len(skill_rows) >= 1

    # Dashboard reflects today's session + non-zero sprechen score
    dash = await client.get("/v1/practice/dashboard", headers=headers)
    assert dash.status_code == 200
    dash_data = dash.json()
    assert dash_data["daily_speaking_today"]["sessions_today"] == 1
    assert dash_data["daily_speaking_today"]["xp_today"] > 0
    assert dash_data["sprechen_score"] > 0


@pytest.mark.asyncio
async def test_daily_speaking_freemium_session_limit_blocks_4th_session(
    client: AsyncClient, db_session: AsyncSession
):
    _, token = await create_user_and_token(db_session, phone="+998905550004")
    headers = {"Authorization": f"Bearer {token}"}

    for pid in ("max-barista", "oma-helga", "jana-studentin"):
        r = await client.post(
            "/v1/practice/daily-speaking/sessions",
            json={"persona_id": pid, "force_new": True, "locale": "uz"},
            headers=headers,
        )
        assert r.status_code == 201

    # 4th new session today for Freemium user -> 429 AI_FREE_DAILY_LIMIT_REACHED
    r4 = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "dr-klein", "force_new": True, "locale": "uz"},
        headers=headers,
    )
    assert r4.status_code == 429
    assert r4.json()["code"] == "AI_FREE_DAILY_LIMIT_REACHED"


@pytest.mark.asyncio
async def test_daily_speaking_bilingual_modes_level_growth_and_vocab_bonus(
    client: AsyncClient, db_session: AsyncSession
):
    _, token = await create_user_and_token(db_session, phone="+998905550005", full_name="Madina")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Verify enriched theme & voice metadata on all 8 personas
    overview_resp = await client.get("/v1/practice/daily-speaking/personas?locale=uz", headers=headers)
    assert overview_resp.status_code == 200
    for p in overview_resp.json()["personas"]:
        assert p["theme_color"].startswith("#")
        assert p["tint_color"].startswith("#")
        assert p["mood_kicker"]
        assert p["feature_badge"]
        assert p["default_voice"] in {"male", "female"}

    # 2. Start free_chat session with Jana at B1 -> target_reply_level must be B2 (+1 growth)
    created = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={
            "persona_id": "jana-studentin",
            "dialogue_mode": "free_chat",
            "learner_level": "B1",
            "voice_gender": "female",
            "force_new": True,
            "locale": "uz",
        },
        headers=headers,
    )
    assert created.status_code == 201
    state = created.json()
    sid = state["session_id"]
    assert state["dialogue_mode"] == "free_chat"
    assert state["learner_level"] == "B1"
    assert state["target_reply_level"] == "B2"
    assert state["voice_gender"] == "female"
    assert state["opening_intro_local"]
    assert state["opening_de_translation"]
    assert len(state["recommended_vocab"]) == 4
    assert len(state["fluency_helpers"]) == 4

    # 3. Turn using recommended B2 vocab word "allerdings" -> awards +10 vocab bonus XP + bilingual reaction
    turn_resp = await client.post(
        f"/v1/practice/daily-speaking/sessions/{sid}/turn",
        json={
            "learner_text": "Heute hatte ich viel Arbeit, allerdings gehe ich abends noch ins Kino.",
            "duration_sec": 20,
            "locale": "uz",
        },
        headers=headers,
    )
    assert turn_resp.status_code == 200
    after_turn = turn_resp.json()
    last_turn = after_turn["turns"][-1]
    assert "allerdings" in last_turn["used_vocab_words"]
    assert "allerdings" in after_turn["used_vocab_words"]
    assert last_turn["persona_reaction_local"]
    assert last_turn["persona_reply_translation"]
    assert last_turn["emotion"] in {"happy", "excited", "curious", "caring", "strict", "proud", "thinking"}
    # Natural (15) + goal unlocked (10) + vocab bonus (10) = 35 XP
    assert last_turn["xp_delta"] >= 25
    assert after_turn["xp_earned"] == last_turn["xp_delta"]

    # 4. Submitting identical vocab word again on turn 2 must NOT double-award bonus for the same word
    turn2_resp = await client.post(
        f"/v1/practice/daily-speaking/sessions/{sid}/turn",
        json={
            "learner_text": "Allerdings finde ich Komödien besonders unterhaltsam!",
            "duration_sec": 35,
            "locale": "uz",
        },
        headers=headers,
    )
    assert turn2_resp.status_code == 200
    assert turn2_resp.json()["used_vocab_words"].count("allerdings") == 1
