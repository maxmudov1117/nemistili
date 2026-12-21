"""Unit & integration tests verifying the teacher methodology audit fixes (Groups A & B)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.practice.daily_personas import (
    MISSION_OPENING_TRANSLATIONS,
    get_mission,
    get_persona,
    get_recommended_vocab,
)
from app.modules.practice.daily_speaking_service import (
    DailySpeakingService,
    _deterministic_turn_analysis,
)
from app.modules.practice.live_ai import (
    GERMAN_ERROR_AUDIT_CHECKLIST,
    UZBEK_GRAMMAR_TERMINOLOGY_RULE,
    evaluate_sprechen_live,
)
from app.modules.practice.live_ws import build_bilingual_live_instruction
from app.modules.practice.vocabulary_service import create_custom_card, review_card
from tests.conftest import create_user_and_token


def test_oma_helga_uses_consistent_formal_sie():
    persona = get_persona("oma-helga")
    assert persona is not None
    assert "formal 'Sie'" in persona["personality_prompt_en"]

    for mission in persona["missions"]:
        opening = mission["opening_de"]
        assert "mein Lieber" not in opening
        assert " du " not in f" {opening.lower()} "
        assert " dein " not in f" {opening.lower()} "
        assert "Sie" in opening or "Ihr" in opening
        for reply in mission["fallback_replies_de"]:
            assert " du " not in f" {reply.lower()} "
            assert " deiner " not in f" {reply.lower()} "

    assert "Sie" in MISSION_OPENING_TRANSLATIONS["helga-apple-cake"]["de"]
    assert "Ihr" in MISSION_OPENING_TRANSLATIONS["helga-childhood-memory"]["de"]


def test_ueberzeugen_synonym_fixed():
    items = get_recommended_vocab("B2", "de")
    by_word = {it["word"]: it["translation"] for it in items}
    assert by_word["überzeugen"] != "argumentieren"
    assert "gewinnen" in by_word["überzeugen"]


def test_live_ws_bilingual_ratio_scales_with_cefr_level():
    persona = get_persona("max-barista")
    assert persona is not None
    mission = get_mission(persona, "max-wrong-coffee")

    a1_prompt = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode="free_chat",
        learner_level="A1",
        target_reply_level="A2",
        learner_name="Aziz",
        locale="uz",
    )
    a2_prompt = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode="free_chat",
        learner_level="A2",
        target_reply_level="B1",
        learner_name="Aziz",
        locale="uz",
    )
    b1_prompt = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode="free_chat",
        learner_level="B1",
        target_reply_level="B2",
        learner_name="Aziz",
        locale="uz",
    )
    b2_prompt = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode="free_chat",
        learner_level="B2",
        target_reply_level="C1",
        learner_name="Aziz",
        locale="uz",
    )

    assert "50% Uzbek / ~50% German" in a1_prompt
    assert "25% Uzbek / ~75% German" in a2_prompt
    assert "10% Uzbek / ~90% German" in b1_prompt
    assert "100% German!" in b2_prompt
    assert "jo'nalish kelishigi" in b1_prompt


def test_deterministic_fallback_and_b2_upgrade_fixes():
    persona = get_persona("max-barista")
    assert persona is not None
    mission = get_mission(persona, "max-wrong-coffee")
    vocab = get_recommended_vocab("B1", "uz")

    # 1. Production AI unavailable fallback must NOT falsely praise broken German
    unavail = _deterministic_turn_analysis(
        learner_text="Der Katze essen Haus gestern.",
        persona=persona,
        mission=mission,
        dialogue_mode="mission",
        target_reply_level="B1",
        recommended_vocab=vocab,
        turn_index=1,
        completed_so_far=[],
        locale="uz",
        ai_unavailable_fallback=True,
    )
    assert unavail["is_natural"] is False
    assert unavail["issue_tag"] == "AI band"
    assert unavail["b2_upgrade_de"] is None

    # 2. Catches Perfekt 'habe ... gegangen' error deterministically
    perfekt = _deterministic_turn_analysis(
        learner_text="Ich habe gestern ins Kino gegangen.",
        persona=persona,
        mission=mission,
        dialogue_mode="mission",
        target_reply_level="B1",
        recommended_vocab=vocab,
        turn_index=1,
        completed_so_far=[],
        locale="uz",
        ai_unavailable_fallback=False,
    )
    assert perfekt["is_natural"] is False
    assert perfekt["issue_tag"] == "Perfekt (sein)"
    assert perfekt["corrected_de"].startswith("Ich bin ")

    # 3. Question b2_upgrade preserves capitalization after colon
    question = _deterministic_turn_analysis(
        learner_text="Könnte ich bitte mit Karte zahlen?",
        persona=persona,
        mission=mission,
        dialogue_mode="mission",
        target_reply_level="B1",
        recommended_vocab=vocab,
        turn_index=1,
        completed_so_far=[],
        locale="uz",
        ai_unavailable_fallback=False,
    )
    assert question["is_natural"] is True
    assert question["b2_upgrade_de"] == "Höflicher formuliert: Könnte ich bitte mit Karte zahlen?"


@pytest.mark.asyncio
async def test_vocabulary_progressive_srs_intervals(db_session: AsyncSession):
    uid_str, _ = await create_user_and_token(db_session, phone="+998909991122", full_name="SRS Tester")
    user_id = uuid.UUID(uid_str)

    card = await create_custom_card(
        db_session,
        user_id,
        front_de="sich auf etwas freuen",
        back_de="biror narsani xursand bo‘lib kutmoq",
        cefr_level="B1",
    )
    cid = uuid.UUID(card["id"])

    # 1st known -> review_count=1, NOT mastered, +1 day
    r1 = await review_card(db_session, user_id, cid, known=True)
    assert r1["review_count"] == 1
    assert r1["mastered"] is False
    dt1 = datetime.fromisoformat(r1["next_review_at"])
    assert (dt1 - datetime.now(timezone.utc)) > timedelta(hours=20)

    # 2nd known -> review_count=2, NOT mastered, +3 days
    r2 = await review_card(db_session, user_id, cid, known=True)
    assert r2["review_count"] == 2
    assert r2["mastered"] is False
    dt2 = datetime.fromisoformat(r2["next_review_at"])
    assert (dt2 - datetime.now(timezone.utc)) > timedelta(days=2, hours=20)

    # 3rd known -> review_count=3, NOT mastered, +7 days
    r3 = await review_card(db_session, user_id, cid, known=True)
    assert r3["review_count"] == 3
    assert r3["mastered"] is False
    dt3 = datetime.fromisoformat(r3["next_review_at"])
    assert (dt3 - datetime.now(timezone.utc)) > timedelta(days=6, hours=20)

    # 4th known -> review_count=4, MASTERED, +14 days
    r4 = await review_card(db_session, user_id, cid, known=True)
    assert r4["review_count"] == 4
    assert r4["mastered"] is True
    dt4 = datetime.fromisoformat(r4["next_review_at"])
    assert (dt4 - datetime.now(timezone.utc)) > timedelta(days=13, hours=20)

    # 5th known -> review_count=5, MASTERED, +30 days
    r5 = await review_card(db_session, user_id, cid, known=True)
    assert r5["review_count"] == 5
    assert r5["mastered"] is True
    dt5 = datetime.fromisoformat(r5["next_review_at"])
    assert (dt5 - datetime.now(timezone.utc)) > timedelta(days=29, hours=20)

    # Reset on unknown -> review_count=0, NOT mastered
    r_reset = await review_card(db_session, user_id, cid, known=False)
    assert r_reset["review_count"] == 0
    assert r_reset["mastered"] is False


@pytest.mark.asyncio
async def test_evaluate_sprechen_text_only_excludes_pronunciation(
    db_session: AsyncSession, monkeypatch
):
    captured: dict[str, str] = {}

    async def fake_call_gemini_json(*, system_prompt: str, user_prompt: str, **kwargs):
        captured["system_prompt"] = system_prompt
        captured["user_prompt"] = user_prompt
        return {
            "estimatedBand": "B1.1",
            "scoreTotal": 75,
            "criteria": [],
            "evidence": [],
            "correctedTextDe": "Ich bin gestern ins Kino gegangen.",
            "nextSteps": ["Perfektda 'sein' ishlatishni mashq qiling."],
        }

    monkeypatch.setattr(
        "app.modules.practice.live_ai.call_gemini_json",
        fake_call_gemini_json,
    )

    result = await evaluate_sprechen_live(
        db_session,
        level="B1",
        transcript=[{"speaker": "user", "text": "Ich habe gestern ins Kino gegangen.", "timestamp_sec": 5}],
        locale="uz",
    )

    assert "NEVER grade, estimate, or invent a score for pronunciation" in captured["system_prompt"]
    assert UZBEK_GRAMMAR_TERMINOLOGY_RULE in captured["system_prompt"]
    assert GERMAN_ERROR_AUDIT_CHECKLIST in captured["system_prompt"]
    assert '"nameDe": "Aussprache' not in captured["user_prompt"]
    assert all("Aussprache" not in c["nameDe"] for c in result["criteria"])
    assert result["scoreTotal"] == 75


@pytest.mark.asyncio
async def test_daily_speaking_complete_session_no_48_percent_floor(
    client, db_session: AsyncSession
):
    _, token = await create_user_and_token(db_session, phone="+998909991133", full_name="Score Tester")
    headers = {"Authorization": f"Bearer {token}"}

    created = await client.post(
        "/v1/practice/daily-speaking/sessions",
        json={"persona_id": "max-barista", "mission_id": "max-wrong-coffee", "locale": "uz"},
        headers=headers,
    )
    assert created.status_code == 201
    sid = created.json()["session_id"]

    # Send 1 short non-natural turn that completes 0 goals
    tr = await client.post(
        f"/v1/practice/daily-speaking/sessions/{sid}/turn",
        json={"learner_text": "hm ok", "duration_sec": 10, "locale": "uz"},
        headers=headers,
    )
    assert tr.status_code == 200

    comp = await client.post(
        f"/v1/practice/daily-speaking/sessions/{sid}/complete",
        json={"duration_sec": 15, "locale": "uz"},
        headers=headers,
    )
    assert comp.status_code == 200
    summary = comp.json()["summary"]
    assert summary["accuracy_estimate_pct"] < 48.0


def test_score_total_sum_and_uzbek_sanitizer():
    from app.modules.practice.live_ai import _compute_score_total, _sanitize_uzbek_grammar_text

    # Reproduces 1_CORRECT arithmetic bug where Gemini returned 19 instead of 96
    criteria = [
        {"score": 20, "maxScore": 20},
        {"score": 19, "maxScore": 20},
        {"score": 19, "maxScore": 20},
        {"score": 19, "maxScore": 20},
        {"score": 19, "maxScore": 20},
    ]
    assert _compute_score_total(criteria, 19) == 96
    assert _compute_score_total([], 55) == 55

    raw_uz = "Dativ ko'makchisi bilan egalik olmosi '-n' oladi; Dativ (o'rin-payt kelishigi) emas."
    cleaned = _sanitize_uzbek_grammar_text(raw_uz)
    assert "egalik olmoshi" in cleaned
    assert "egalik olmosi" not in cleaned
    assert "jo‘nalish kelishigi" in cleaned
    assert "o'rin-payt" not in cleaned


def test_a1_placement_bank_and_konjunktiv_simplified():
    from app.modules.practice.placement_bank import STAGE1_BANK, get_stage2_payload
    from app.modules.practice.placement_service import _compute_overall_subband, _score_to_band

    passage_b = STAGE1_BANK["B"]["lesen"]["part2"]["passage_de"]
    assert "verliert das Team" in passage_b
    assert "ist um fast ein Viertel zurückgegangen" in passage_b
    assert "funktioniert das Modell" in passage_b
    assert "verliere" not in passage_b

    for variant in ("A", "B"):
        a1_stage2 = get_stage2_payload(variant, "A1")
        assert a1_stage2["hoeren"]["tracks"]
        assert a1_stage2["schreiben"]["section_code"] == "schreiben"
        assert a1_stage2["sprechen"]["section_code"] == "sprechen"

    assert _score_to_band(40.0, "A1") == "A1.1"
    assert _score_to_band(75.0, "A1") == "A1.2"
    assert _compute_overall_subband(40.0, "A1", False) == "A1.1"
    assert _compute_overall_subband(70.0, "A1", False) == "A1.2"
