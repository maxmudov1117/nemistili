"""Integration & security tests for Adaptive 5-Skill Placement Diagnostic (ADR-001)."""

from __future__ import annotations

import json
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.learning_plan.models import SkillState
from app.modules.practice.models import PlacementItemResponse
from app.modules.practice.placement_bank import STAGE1_BANK, STAGE2_BANK
from tests.conftest import create_user_and_token


def _stage1_answers(variant: str, *, mode: str) -> tuple[dict[str, str], dict[str, str]]:
    """Build Lesen + Sprachbausteine answers to hit low (<45%), mid (~62%), or high (100%)."""
    lesen_raw = STAGE1_BANK[variant]["lesen"]
    sb_raw = STAGE1_BANK[variant]["sprachbausteine"]
    lesen_items = lesen_raw["part1"]["items"] + lesen_raw["part2"]["items"]
    sb_items = sb_raw["items"]

    lesen_ans: dict[str, str] = {}
    sb_ans: dict[str, str] = {}

    if mode == "high":
        for it in lesen_items:
            lesen_ans[it["id"]] = it["correct_answer"]
        for it in sb_items:
            sb_ans[it["id"]] = it["correct_answer"]
    elif mode == "mid":
        # 5/8 Lesen + 5/8 Sprachbausteine = 10/16 = 62.5% -> B1 tier
        for idx, it in enumerate(lesen_items):
            lesen_ans[it["id"]] = it["correct_answer"] if idx < 5 else "__wrong__"
        for idx, it in enumerate(sb_items):
            sb_ans[it["id"]] = it["correct_answer"] if idx < 5 else "__wrong__"
    else:
        # 2/8 Lesen + 2/8 Sprachbausteine = 4/16 = 25% -> A2 tier
        for idx, it in enumerate(lesen_items):
            lesen_ans[it["id"]] = it["correct_answer"] if idx < 2 else "__wrong__"
        for idx, it in enumerate(sb_items):
            sb_ans[it["id"]] = it["correct_answer"] if idx < 2 else "__wrong__"

    return lesen_ans, sb_ans


def _hoeren_answers(variant: str, tier: str, *, all_correct: bool = True) -> dict[str, str]:
    ans: dict[str, str] = {}
    for tr in STAGE2_BANK[variant][tier]["hoeren"]["tracks"]:
        for q in tr["questions"]:
            ans[q["id"]] = q["correct_answer"] if all_correct else "__wrong__"
    return ans


@pytest.mark.asyncio
async def test_placement_requires_authentication(client: AsyncClient):
    fake_id = uuid.uuid4()
    r1 = await client.post("/v1/practice/placement/sessions", json={"self_reported_goal": "B1"})
    r2 = await client.get("/v1/practice/placement/sessions/latest")
    r3 = await client.get(f"/v1/practice/placement/sessions/{fake_id}")
    r4 = await client.post(
        f"/v1/practice/placement/sessions/{fake_id}/sections/lesen",
        json={"answers": {}},
    )
    r5 = await client.post(
        f"/v1/practice/placement/sessions/{fake_id}/audio-play",
        json={"track_id": "A_B1_H_T1"},
    )
    r6 = await client.get("/v1/practice/placement/history")
    for resp in (r1, r2, r3, r4, r5, r6):
        assert resp.status_code == 401


@pytest.mark.asyncio
async def test_placement_idor_protection(client: AsyncClient, db_session: AsyncSession):
    _, owner_token = await create_user_and_token(db_session, phone="+998904110001", full_name="Owner")
    _, attacker_token = await create_user_and_token(db_session, phone="+998904110002", full_name="Attacker")
    owner_h = {"Authorization": f"Bearer {owner_token}"}
    att_h = {"Authorization": f"Bearer {attacker_token}"}

    created = await client.post(
        "/v1/practice/placement/sessions",
        json={"self_reported_goal": "B1", "force_new": True},
        headers=owner_h,
    )
    assert created.status_code == 201
    sid = created.json()["session_id"]

    assert (await client.get(f"/v1/practice/placement/sessions/{sid}", headers=att_h)).status_code == 403
    assert (
        await client.post(
            f"/v1/practice/placement/sessions/{sid}/sections/lesen",
            json={"answers": {}},
            headers=att_h,
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/v1/practice/placement/sessions/{sid}/audio-play",
            json={"track_id": "A_B1_H_T1"},
            headers=att_h,
        )
    ).status_code == 403
    assert (
        await client.get(
            f"/v1/practice/placement/sessions/{sid}/tracks/A_B1_H_T1/audio",
            headers=att_h,
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_payload_strips_answer_keys_and_audio_scripts(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998904110003")
    headers = {"Authorization": f"Bearer {token}"}

    resp = await client.post(
        "/v1/practice/placement/sessions",
        json={"self_reported_goal": "B1"},
        headers=headers,
    )
    assert resp.status_code == 201
    body = resp.json()
    serialized = json.dumps(body)
    assert "correct_answer" not in serialized
    assert "audio_script_de" not in serialized

    # Unlock Stage 2 (B1 mid)
    l_ans, sb_ans = _stage1_answers("A", mode="mid")
    await client.post(
        f"/v1/practice/placement/sessions/{body['session_id']}/sections/lesen",
        json={"answers": l_ans},
        headers=headers,
    )
    s2 = await client.post(
        f"/v1/practice/placement/sessions/{body['session_id']}/sections/sprachbausteine",
        json={"answers": sb_ans},
        headers=headers,
    )
    assert s2.status_code == 200
    s2_body = s2.json()
    assert s2_body["adaptive_tier"] == "B1"
    s2_json = json.dumps(s2_body)
    assert "correct_answer" not in s2_json
    assert "audio_script_de" not in s2_json
    assert "fallback_replies_de" not in s2_json


@pytest.mark.asyncio
async def test_adaptive_branching_low_mid_high_and_variant_rotation(
    client: AsyncClient, db_session: AsyncSession
):
    # 1. Low branch -> A1 tier -> A1.1
    _, t_low = await create_user_and_token(db_session, phone="+998904110004")
    h_low = {"Authorization": f"Bearer {t_low}"}
    s_low = (await client.post("/v1/practice/placement/sessions", json={}, headers=h_low)).json()
    sid_low = s_low["session_id"]
    l_low, sb_low = _stage1_answers(s_low["variant_code"], mode="low")
    await client.post(f"/v1/practice/placement/sessions/{sid_low}/sections/lesen", json={"answers": l_low}, headers=h_low)
    after_sb_low = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid_low}/sections/sprachbausteine",
            json={"answers": sb_low},
            headers=h_low,
        )
    ).json()
    assert after_sb_low["adaptive_tier"] == "A1"
    await client.post(
        f"/v1/practice/placement/sessions/{sid_low}/sections/hoeren",
        json={"answers": _hoeren_answers(s_low["variant_code"], "A1", all_correct=False)},
        headers=h_low,
    )
    await client.post(
        f"/v1/practice/placement/sessions/{sid_low}/sections/schreiben",
        json={"text_content": "Hallo Tim, ich komme um vier Uhr."},
        headers=h_low,
    )
    final_low = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid_low}/sections/sprechen",
            json={"part_a_transcript": "", "dialogue_turns": [], "input_mode": "voice"},
            headers=h_low,
        )
    ).json()
    assert final_low["status"] == "completed"
    assert final_low["result"]["estimated_cefr"] in {"A1.1", "A1.2"}
    assert final_low["result"]["dual_gate"]["dual_gate_passed"] is False

    # 2. High branch -> B2 tier -> B2.1/B2.2 + Variant rotation A -> B
    uid_high, t_high = await create_user_and_token(db_session, phone="+998904110005")
    h_high = {"Authorization": f"Bearer {t_high}"}
    s_high = (await client.post("/v1/practice/placement/sessions", json={"self_reported_goal": "B2"}, headers=h_high)).json()
    assert s_high["variant_code"] == "A"
    sid_high = s_high["session_id"]
    l_high, sb_high = _stage1_answers("A", mode="high")
    await client.post(f"/v1/practice/placement/sessions/{sid_high}/sections/lesen", json={"answers": l_high}, headers=h_high)
    after_sb_high = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid_high}/sections/sprachbausteine",
            json={"answers": sb_high},
            headers=h_high,
        )
    ).json()
    assert after_sb_high["adaptive_tier"] == "B2"

    # Server replay limit test on Track 1 (max_replays=1)
    play1 = await client.post(
        f"/v1/practice/placement/sessions/{sid_high}/audio-play",
        json={"track_id": "A_B2_H_T1"},
        headers=h_high,
    )
    assert play1.status_code == 200
    assert play1.json()["replays_remaining"] == 0
    play2 = await client.post(
        f"/v1/practice/placement/sessions/{sid_high}/audio-play",
        json={"track_id": "A_B2_H_T1"},
        headers=h_high,
    )
    assert play2.status_code == 429
    assert play2.json()["code"] == "REPLAY_LIMIT_REACHED"

    await client.post(
        f"/v1/practice/placement/sessions/{sid_high}/sections/hoeren",
        json={"answers": _hoeren_answers("A", "B2", all_correct=True)},
        headers=h_high,
    )
    rich_text = (
        "Sehr geehrte Damen und Herren, ich habe am vergangenen Montag Ihren Online-Kurs gebucht, "
        "weil ich mich gezielt auf die B2-Prüfung vorbereite. Leider sind bereits zwei Termine ausgefallen, "
        "obwohl ich meine Arbeitszeiten extra angepasst habe. Deshalb schlage ich vor, dass wir feste "
        "Nachholtermine am Wochenende vereinbaren. Mit freundlichen Grüßen."
    )
    await client.post(
        f"/v1/practice/placement/sessions/{sid_high}/sections/schreiben",
        json={"text_content": rich_text, "time_spent_ms": 180000},
        headers=h_high,
    )
    # Interactive examiner reply turn
    examiner_turn = await client.post(
        f"/v1/practice/placement/sessions/{sid_high}/sprechen-reply",
        json={
            "history": [],
            "user_text": "Ich würde vorschlagen, dass wir das Budget auf Infostände und einen kurzen Vortrag aufteilen.",
        },
        headers=h_high,
    )
    assert examiner_turn.status_code == 200
    assert examiner_turn.json()["turn_index"] == 1

    final_high = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid_high}/sections/sprechen",
            json={
                "part_a_transcript": (
                    "Ich bin der Meinung, dass hybride Lernmodelle sehr hilfreich sind, weil Berufstätige "
                    "dadurch flexibel bleiben. Allerdings darf der persönliche Austausch im Seminar nicht fehlen, "
                    "deshalb empfehle ich eine ausgewogene Kombination."
                ),
                "dialogue_turns": [
                    {
                        "speaker": "learner",
                        "text": "Ich würde vorschlagen, dass wir mehrere kleine Stände organisieren, damit die Gäste Fragen stellen können.",
                    },
                    {
                        "speaker": "learner",
                        "text": "Außerdem sollten zweisprachige Studierende beim Empfang helfen, weil dann alle alles gut verstehen.",
                    },
                ],
                "input_mode": "voice",
                "audio_duration_sec": 72,
                "time_spent_ms": 95000,
            },
            headers=h_high,
        )
    ).json()
    assert final_high["status"] == "completed"
    res = final_high["result"]
    assert res["adaptive_tier"] == "B2"
    assert res["estimated_cefr"] in {"B2.1", "B2.2"}
    assert res["dual_gate"]["dual_gate_passed"] is True
    assert "Taxminiy baho" in res["disclaimer_uz"]

    # Upgrade user to Standart plan (paid users can retake placement tests with Variant rotation)
    import uuid as _uuid
    from sqlalchemy import select as _select
    from app.modules.billing.models import Plan as _Plan
    from app.modules.billing.service import BillingService as _BillingService

    std_plan = (await db_session.execute(_select(_Plan).where(_Plan.code == "standart"))).scalar_one()
    await _BillingService(db_session).assign_plan_to_user(_uuid.UUID(uid_high), std_plan.id)
    await db_session.commit()

    # Second session rotates to Variant B
    s_second = (await client.post("/v1/practice/placement/sessions", json={"force_new": True}, headers=h_high)).json()
    assert s_second["variant_code"] == "B"

    # History contains 1 completed session
    hist = await client.get("/v1/practice/placement/history", headers=h_high)
    assert hist.status_code == 200
    assert len(hist.json()) == 1
    assert hist.json()[0]["variant_code"] == "A"


@pytest.mark.asyncio
async def test_anti_fake_sprechen_dual_gate_mismatch_and_learning_plan_side_effects(
    client: AsyncClient, db_session: AsyncSession
):
    uid_str, token = await create_user_and_token(db_session, phone="+998904110006")
    headers = {"Authorization": f"Bearer {token}"}

    s = (await client.post("/v1/practice/placement/sessions", json={}, headers=headers)).json()
    sid = s["session_id"]

    # High written performance in B1/B2
    l_ans, sb_ans = _stage1_answers("A", mode="mid")
    # Make sure there is at least one wrong item so weak_skills are generated for LearningPlanService
    await client.post(f"/v1/practice/placement/sessions/{sid}/sections/lesen", json={"answers": l_ans}, headers=headers)
    # Give high scores in SB/H/W so written gate clearly passes >=60%
    sb_all_ok = {it["id"]: it["correct_answer"] for it in STAGE1_BANK["A"]["sprachbausteine"]["items"]}
    sb_res = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid}/sections/sprachbausteine",
            json={"answers": sb_all_ok},
            headers=headers,
        )
    ).json()
    tier = sb_res["adaptive_tier"]
    await client.post(
        f"/v1/practice/placement/sessions/{sid}/sections/hoeren",
        json={"answers": _hoeren_answers("A", tier, all_correct=True)},
        headers=headers,
    )
    await client.post(
        f"/v1/practice/placement/sessions/{sid}/sections/schreiben",
        json={
            "text_content": (
                "Liebe Elena, ich bin letzte Woche in eine ruhige Wohnung gezogen, weil mein Arbeitsweg "
                "jetzt viel kürzer ist. Obwohl das Zimmer etwas kleiner ist, habe ich einen sonnigen Balkon. "
                "Wollen wir am Samstag zusammen einen Kaffee trinken? Viele Grüße."
            )
        },
        headers=headers,
    )

    # Submit EMPTY/minimal Sprechen (<5 words) -> must score 0.0 and fail ONLY the oral gate
    final_res = (
        await client.post(
            f"/v1/practice/placement/sessions/{sid}/sections/sprechen",
            json={"part_a_transcript": "Hallo", "dialogue_turns": [], "input_mode": "voice"},
            headers=headers,
        )
    ).json()
    assert final_res["status"] == "completed"
    diag = final_res["result"]
    sprechen_sec = next(sec for sec in diag["sections"] if sec["section_code"] == "sprechen")
    assert sprechen_sec["score_percent"] == 0.0
    assert sprechen_sec["insufficient_evidence"] is True
    assert diag["dual_gate"]["written_passed"] is True
    assert diag["dual_gate"]["oral_passed"] is False
    assert diag["dual_gate"]["dual_gate_passed"] is False
    assert diag["dual_gate"]["gate_mismatch"] is True

    # Verify DB persistence of PlacementItemResponse and SkillState propagation
    item_rows = (
        await db_session.execute(
            select(PlacementItemResponse).where(PlacementItemResponse.session_id == uuid.UUID(sid))
        )
    ).scalars().all()
    # 8 Lesen + 8 Sprachbausteine + 6 Hören + 1 Schreiben + 1 Sprechen = 24 item responses
    assert len(item_rows) == 24

    skill_rows = (
        await db_session.execute(select(SkillState).where(SkillState.user_id == uuid.UUID(uid_str)))
    ).scalars().all()
    assert len(skill_rows) >= 1
