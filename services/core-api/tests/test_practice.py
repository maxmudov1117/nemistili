"""Tests for Practice module: Lesen/Hören auto-grading, Placement test, ExamProfileVersion preservation, Voice one-time token."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.modules.identity.service import IdentityService
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_lesen_auto_grader_all_question_types_and_explanations(
    client: AsyncClient, db_session: AsyncSession
):
    _, token = await create_user_and_token(db_session, phone="+998903331122")
    headers = {"Authorization": f"Bearer {token}"}

    # Fetch Goethe B1 Lesen task
    profile = (await client.get("/v1/catalog/profiles/goethe-format-b1/B1")).json()
    lesen_mod = next(m for m in profile["modules"] if m["code"] == "lesen")
    lesen_task_id = lesen_mod["task_types"][0]["tasks"][0]["id"]
    expected_pv_id = profile["profile_version"]["id"]

    # Start attempt -> preserves ExamProfileVersion
    att_resp = await client.post(
        "/v1/practice/attempts",
        json={"task_id": lesen_task_id, "mode": "practice"},
        headers=headers,
    )
    assert att_resp.status_code == 201
    attempt = att_resp.json()
    assert attempt["exam_profile_version_id"] == expected_pv_id

    # Submit answers (3 correct, 1 wrong to test weak skills + grammar explanations)
    submit = await client.post(
        f"/v1/practice/attempts/{attempt['id']}/submit-objective",
        json={
            "answers": {
                "q1": False,  # true_false -> correct (2 pts)
                "q2": "B",    # multiple_choice -> correct (3 pts)
                "q3": "weil", # fill_in_the_blank -> wrong (expected obwohl, 0/2 pts)
                "q4": {"stau": "2", "fitter": "1"},  # matching -> correct (3 pts)
            }
        },
        headers=headers,
    )
    assert submit.status_code == 200
    graded = submit.json()
    assert graded["status"] == "graded"
    assert graded["auto_score"] == 8.0
    assert graded["max_score"] == 10.0
    detail = graded["grading_detail_json"]
    assert detail["percent"] == 80.0
    assert "bog'lovchilar (weil/obwohl/deshalb)" in detail["weak_skills"]
    q3_item = next(i for i in detail["items"] if i["question_id"] == "q3")
    assert q3_item["is_correct"] is False
    assert "obwohl" in q3_item["grammar_explanation_uz"]


@pytest.mark.asyncio
async def test_placement_test_and_one_time_voice_token(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998903331199")
    headers = {"Authorization": f"Bearer {token}"}

    start = await client.post("/v1/practice/placement/start", json={"target_cefr": "B1"}, headers=headers)
    assert start.status_code == 201
    tasks = start.json()["tasks"]
    modules = {t["module_code"] for t in tasks}
    assert {"lesen", "hoeren", "sprechen"}.issubset(modules)

    # Issue one-time Voice Gateway token for Sprechen attempt
    sprechen_task = next(t for t in tasks if t["module_code"] == "sprechen")
    vt_resp = await client.post(
        f"/v1/practice/attempts/{sprechen_task['attempt_id']}/voice-token",
        headers=headers,
    )
    assert vt_resp.status_code == 200
    voice_token = vt_resp.json()["voice_token"]

    # Redeem once -> succeeds; second redemption -> 401 VOICE_TOKEN_ALREADY_USED
    identity_svc = IdentityService(db_session)
    claims = await identity_svc.redeem_voice_session_token(voice_token)
    assert claims["attempt_id"] == sprechen_task["attempt_id"]

    with pytest.raises(AppError) as exc_info:
        await identity_svc.redeem_voice_session_token(voice_token)
    assert exc_info.value.code == "VOICE_TOKEN_ALREADY_USED"

    # Submit Hören placement task & fetch placement summary
    hoeren_task = next(t for t in tasks if t["module_code"] == "hoeren")
    await client.post(
        f"/v1/practice/attempts/{hoeren_task['attempt_id']}/submit-objective",
        json={"answers": {"h1": "B"}},
        headers=headers,
    )
    res = await client.get("/v1/practice/placement/result", headers=headers)
    assert res.status_code == 200
    assert res.json()["estimated_cefr"] == "B2"
    assert res.json()["disclaimer_uz"] == "Taxminiy baho, rasmiy imtihon natijasi emas."
