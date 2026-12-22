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
        "anna-baeckerei",
        "tim-nachbar",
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


@pytest.mark.asyncio
async def test_bilingual_tts_pcm_to_wav_and_endpoint(client: AsyncClient, monkeypatch):
    import base64
    from app.modules.practice import tts_helper

    # 1. Verify _pcm24k_to_wav produces a valid 44-byte RIFF/WAVE header + payload
    raw_pcm = b"\x00\x00" * 120
    wav = tts_helper._pcm24k_to_wav(raw_pcm, sample_rate=24000)
    assert wav[:4] == b"RIFF"
    assert wav[8:12] == b"WAVE"
    assert wav[36:40] == b"data"
    assert len(wav) == 44 + len(raw_pcm)

    # 2. Verify unsupported locale 'en' is still rejected
    bad = await client.get("/v1/practice/tts", params={"text": "Hello", "tl": "en"})
    assert bad.status_code == 400
    assert bad.json()["code"] == "UNSUPPORTED_TTS_LOCALE"

    # 3. Mock Gemini TTS response + S3 storage and verify bilingual WAV endpoint
    fake_store: dict[str, bytes] = {}

    class FakeStorage:
        def get_bytes(self, key: str):
            return fake_store.get(key)

        def upload_bytes(self, key: str, data: bytes, content_type: str = ""):
            fake_store[key] = data

    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "inlineData": {
                                        "mimeType": "audio/L16;codec=pcm;rate=24000",
                                        "data": base64.b64encode(raw_pcm).decode("ascii"),
                                    }
                                }
                            ]
                        }
                    }
                ]
            }

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url: str, json: dict, headers: dict | None = None):
            assert "gemini-2.5-flash-preview-tts" in url
            assert json["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Kore"
            return FakeResp()

    monkeypatch.setattr(tts_helper, "StorageService", FakeStorage)
    monkeypatch.setattr(tts_helper.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(
        tts_helper,
        "get_settings",
        lambda: type("S", (), {"GEMINI_API_KEY": "fake-key-for-test"})(),
    )

    resp = await client.get(
        "/v1/practice/tts",
        params={"text": "Salom! Wie geht es dir?", "tl": "bilingual", "voice": "female"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("audio/wav")
    assert resp.headers["x-tts-provider"] == "gemini-tts"
    assert resp.content[:4] == b"RIFF"

    # Second identical request hits cache
    resp2 = await client.get(
        "/v1/practice/tts",
        params={"text": "Salom! Wie geht es dir?", "tl": "bilingual", "voice": "female"},
    )
    assert resp2.status_code == 200
    assert resp2.headers["x-tts-cache"] == "HIT"


@pytest.mark.asyncio
async def test_bilingual_live_ws_instruction_and_auth_guards(db_session: AsyncSession):
    from unittest.mock import AsyncMock, MagicMock
    from app.modules.practice.daily_personas import get_mission, get_persona
    from app.modules.practice.live_ws import build_bilingual_live_instruction, handle_daily_live_websocket

    persona = get_persona("max-barista")
    assert persona is not None
    mission = get_mission(persona, "max-wrong-coffee")
    instr = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode="free_chat",
        learner_level="B1",
        target_reply_level="B2",
        learner_name="Aziz Karimov",
        locale="uz",
    )
    assert "Aziz" in instr
    assert "Uzbek" in instr
    assert "German" in instr
    assert "B2" in instr

    # Invalid JWT closes with 4401
    ws_bad = MagicMock()
    ws_bad.close = AsyncMock()
    await handle_daily_live_websocket(
        ws_bad,
        session_id=uuid.uuid4(),
        token="invalid-token",
        locale="uz",
        db=db_session,
    )
    ws_bad.close.assert_awaited_once()
    assert ws_bad.close.call_args.kwargs["code"] == 4401

    # Cross-user IDOR closes with 4403
    from app.modules.practice.models import DailySpeakingSession

    owner_id_str, _ = await create_user_and_token(db_session, phone="+998905559901", full_name="Owner")
    _, att_token = await create_user_and_token(db_session, phone="+998905559902", full_name="Attacker")
    sess = DailySpeakingSession(
        user_id=uuid.UUID(owner_id_str),
        persona_id="max-barista",
        mission_id="max-wrong-coffee",
    )
    db_session.add(sess)
    await db_session.flush()

    ws_idor = MagicMock()
    ws_idor.close = AsyncMock()
    await handle_daily_live_websocket(
        ws_idor,
        session_id=sess.id,
        token=att_token,
        locale="uz",
        db=db_session,
    )
    ws_idor.close.assert_awaited_once()
    assert ws_idor.close.call_args.kwargs["code"] == 4403


@pytest.mark.asyncio
async def test_daily_speaking_super_admin_has_unlimited_sessions(
    client: AsyncClient, db_session: AsyncSession
):
    from app.modules.identity.models import UserRole

    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998905559910",
        full_name="Owner Admin",
        roles=[UserRole.LEARNER, UserRole.SUPER_ADMIN],
    )
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Verify super_admin can open 5 sessions/day (>3 free limit) cleanly
    for pid in ("max-barista", "oma-helga", "jana-studentin", "lukas-startup", "dr-klein"):
        r = await client.post(
            "/v1/practice/daily-speaking/sessions",
            json={"persona_id": pid, "force_new": True, "locale": "uz"},
            headers=headers,
        )
        assert r.status_code == 201, f"Expected 201 for {pid}, got {r.status_code}: {r.text}"

    ov = await client.get("/v1/practice/daily-speaking/personas?locale=uz", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["is_premium"] is True


@pytest.mark.asyncio
async def test_text_turn_uses_gemini_reply_when_configured(
    client: AsyncClient, db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
):
    """The learner must get the model's reply, not the canned fallback."""
    from app.core.config import get_settings
    from app.modules.practice import daily_speaking_service

    _, token = await create_user_and_token(db_session, phone="+998905550077")
    headers = {"Authorization": f"Bearer {token}"}
    calls: list[dict] = []

    async def fake_gemini(**kwargs):
        calls.append(kwargs)
        return {"persona_reply_de": "Antwort vom Modell.", "is_natural": True}

    monkeypatch.setattr(daily_speaking_service, "call_gemini_json", fake_gemini)
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(get_settings(), "APP_ENV", "development")

    created = await client.post(
        "/v1/practice/daily-speaking/sessions", json={"persona_id": "max-barista"}, headers=headers
    )
    turn = await client.post(
        f"/v1/practice/daily-speaking/sessions/{created.json()['session_id']}/turn",
        json={"learner_text": "Ich möchte einen Kaffee.", "duration_sec": 5},
        headers=headers,
    )
    assert turn.status_code == 200, turn.text
    assert len(calls) == 1 and calls[0]["is_premium"] is False
    assert turn.json()["turns"][-1]["persona_reply_de"] == "Antwort vom Modell."
