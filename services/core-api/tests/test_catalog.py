"""Tests for the data-driven Exam Profile Engine (Catalog module)."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_seeded_goethe_b1_and_telc_b1_b2_profiles(client: AsyncClient):
    exams = await client.get("/v1/catalog/exams")
    assert exams.status_code == 200
    slugs = {e["slug"] for e in exams.json()}
    assert "goethe-format-b1" in slugs
    assert "telc-format-deutsch" in slugs

    goethe_b1 = await client.get("/v1/catalog/profiles/goethe-format-b1/B1")
    assert goethe_b1.status_code == 200
    profile = goethe_b1.json()
    assert profile["exam"]["disclaimer_uz"] == "Taxminiy baho, rasmiy imtihon natijasi emas."
    assert profile["profile_version"]["version_tag"] == "2026.1-goethe-b1"
    module_codes = [m["code"] for m in profile["modules"]]
    assert module_codes == ["lesen", "hoeren", "schreiben", "sprechen"]

    telc_b2 = await client.get("/v1/catalog/profiles/telc-format-deutsch/B2")
    assert telc_b2.status_code == 200
    assert telc_b2.json()["profile_version"]["version_tag"] == "2026.1-telc-b2"


@pytest.mark.asyncio
async def test_codeless_extensibility_add_new_telc_b2_beruf_via_api(
    client: AsyncClient, db_session: AsyncSession
):
    """Adding a brand new exam + level + module + TaskType + Task works purely via data/API."""
    _, editor_token = await create_user_and_token(
        db_session,
        phone="+998902223344",
        full_name="Content Editor",
        roles=[UserRole.CONTENT_EDITOR],
    )
    headers = {"Authorization": f"Bearer {editor_token}"}

    # 1. Create Exam
    exam_resp = await client.post(
        "/v1/catalog/exams",
        json={
            "slug": "telc-b2-beruf-custom",
            "title": "Deutsch B2 Beruf Übungsprofil",
            "format_family": "telc_format",
            "description": "Added dynamically with zero code changes.",
        },
        headers=headers,
    )
    assert exam_resp.status_code == 201
    exam_id = exam_resp.json()["id"]

    # 2. Create Level B2
    lvl_resp = await client.post(
        f"/v1/catalog/exams/{exam_id}/levels",
        json={"cefr_code": "B2", "title": "Beruf B2", "passing_score_percent": 60, "total_duration_minutes": 180},
        headers=headers,
    )
    assert lvl_resp.status_code == 201
    level_id = lvl_resp.json()["id"]

    # 3. Create ExamProfileVersion
    pv_resp = await client.post(
        f"/v1/catalog/levels/{level_id}/profile-versions",
        json={"version_tag": "2026.2-telc-b2-beruf", "snapshot_json": {"beruf": True}},
        headers=headers,
    )
    assert pv_resp.status_code == 201

    # 4. Create Module & new custom TaskType
    mod_resp = await client.post(
        f"/v1/catalog/levels/{level_id}/modules",
        json={"code": "mediation", "title": "Sprachmittlung", "duration_minutes": 25, "max_score": 100},
        headers=headers,
    )
    assert mod_resp.status_code == 201
    mod_id = mod_resp.json()["id"]

    tt_resp = await client.post(
        f"/v1/catalog/modules/{mod_id}/task-types",
        json={
            "code": "beruf_kundenbeschwerde",
            "title": "Kundenbeschwerde beantworten",
            "scoring_mode": "ai_text",
            "time_limit_seconds": 1500,
            "max_points": 100,
        },
        headers=headers,
    )
    assert tt_resp.status_code == 201
    tt_id = tt_resp.json()["id"]

    # 5. Create Task
    task_resp = await client.post(
        "/v1/catalog/tasks",
        json={
            "task_type_id": tt_id,
            "slug": "telc-b2-beruf-beschwerde-1",
            "title": "Antwort auf eine Lieferverzögerung",
            "prompt_json": {"instructions_de": "Schreiben Sie eine höfliche Antwort an den Kunden."},
            "status": "published",
        },
        headers=headers,
    )
    assert task_resp.status_code == 201

    # 6. Verify full profile is immediately live
    fetched = await client.get("/v1/catalog/profiles/telc-b2-beruf-custom/B2")
    assert fetched.status_code == 200
    assert fetched.json()["modules"][0]["code"] == "mediation"
    assert fetched.json()["modules"][0]["task_types"][0]["code"] == "beruf_kundenbeschwerde"
