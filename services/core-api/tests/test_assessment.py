"""Tests for Assessment module: Immutable assessments, re-scoring creates new record, teacher override calibration."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_immutable_assessments_rescore_and_teacher_override(
    client: AsyncClient, db_session: AsyncSession
):
    _, learner_token = await create_user_and_token(db_session, phone="+998904441100", full_name="Madina")
    _, teacher_token = await create_user_and_token(
        db_session,
        phone="+998904441101",
        full_name="Frau Lehrerin",
        roles=[UserRole.TEACHER],
    )
    learner_headers = {"Authorization": f"Bearer {learner_token}"}
    teacher_headers = {"Authorization": f"Bearer {teacher_token}"}

    # Get Schreiben task
    profile = (await client.get("/v1/catalog/profiles/goethe-format-b1/B1")).json()
    schreiben_mod = next(m for m in profile["modules"] if m["code"] == "schreiben")
    schreiben_task_id = schreiben_mod["task_types"][0]["tasks"][0]["id"]

    attempt = (
        await client.post(
            "/v1/practice/attempts",
            json={"task_id": schreiben_task_id, "mode": "practice"},
            headers=learner_headers,
        )
    ).json()

    # Submit German writing response
    writing_text = (
        "Lieber Lukas, ich bin letzte Woche in eine neue Wohnung umgezogen, weil die alte Wohnung "
        "zu klein war. Die neue Wohnung hat zwei helle Zimmer und einen Balkon. "
        "Deshalb habe ich am Samstag eine kleine Einweihungsfeier geplant. "
        "Möchtest du vorbeikommen? Viele Grüße, Madina"
    )
    sub_resp = await client.post(
        f"/v1/practice/attempts/{attempt['id']}/submit-writing",
        json={"text_content": writing_text},
        headers=learner_headers,
    )
    assert sub_resp.status_code == 200

    # List assessments -> v1 exists with legal disclaimer
    v1_list = (
        await client.get(f"/v1/assessments/attempts/{attempt['id']}", headers=learner_headers)
    ).json()
    assert len(v1_list) == 1
    v1 = v1_list[0]
    assert v1["version_number"] == 1
    assert v1["disclaimer_uz"] == "Taxminiy baho, rasmiy imtihon natijasi emas."

    # Re-score -> creates NEW immutable v2 superseding v1
    rescore_resp = await client.post(
        f"/v1/assessments/{v1['id']}/rescore",
        json={"reason": "prompt_upgrade", "prompt_version": "v2.0"},
        headers=teacher_headers,
    )
    assert rescore_resp.status_code == 201
    v2 = rescore_resp.json()
    assert v2["id"] != v1["id"]
    assert v2["version_number"] == 2
    assert v2["supersedes_assessment_id"] == v1["id"]
    assert v2["prompt_version"] == "v2.0"

    # Teacher override -> creates HumanReview (calibration) AND immutable v3
    override_resp = await client.post(
        f"/v1/assessments/{v2['id']}/teacher-override",
        json={
            "human_score": 88.5,
            "estimated_cefr": "B1",
            "criterion_overrides": {"grammatik": 22.5},
            "reviewer_notes": "Sehr gute Struktur und klare Begründung.",
        },
        headers=teacher_headers,
    )
    assert override_resp.status_code == 201
    data = override_resp.json()
    assert data["review"]["human_score"] == 88.5
    assert data["review"]["calibration_eligible"] is True
    assert data["new_assessment"]["version_number"] == 3
    assert data["new_assessment"]["source"] == "teacher_override"
    assert data["new_assessment"]["supersedes_assessment_id"] == v2["id"]

    # Confirm all 3 immutable versions are preserved intact
    all_versions = (
        await client.get(f"/v1/assessments/attempts/{attempt['id']}", headers=learner_headers)
    ).json()
    assert [a["version_number"] for a in all_versions] == [1, 2, 3]
    assert all_versions[0]["overall_score"] == v1["overall_score"]
