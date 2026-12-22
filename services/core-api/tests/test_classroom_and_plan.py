"""Tests for Classroom (School, Class invite code, Assignments, CSV export) and Learning Plan."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_classroom_flow_and_csv_export(client: AsyncClient, db_session: AsyncSession):
    _, teacher_token = await create_user_and_token(
        db_session,
        phone="+998906661100",
        full_name="O'qituvchi Ali",
        roles=[UserRole.TEACHER, UserRole.SCHOOL_ADMIN],
    )
    _, student_token = await create_user_and_token(
        db_session,
        phone="+998906661101",
        full_name="O'quvchi Bobur",
    )
    teacher_headers = {"Authorization": f"Bearer {teacher_token}"}
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # 1. Create School & Class
    school = (
        await client.post(
            "/v1/classroom/schools",
            json={"name": "Toshkent Deutsch Zentrum", "city": "Toshkent"},
            headers=teacher_headers,
        )
    ).json()
    cls = (
        await client.post(
            "/v1/classroom/classes",
            json={"school_id": school["id"], "name": "B1 Intensive Gruppe A", "target_cefr": "B1"},
            headers=teacher_headers,
        )
    ).json()
    assert cls["invite_code"].startswith("SW")

    # 2. Student joins via invite code
    join_resp = await client.post(
        "/v1/classroom/classes/join",
        json={"invite_code": cls["invite_code"]},
        headers=student_headers,
    )
    assert join_resp.status_code == 201

    # 3. Teacher assigns Hören task
    profile = (await client.get("/v1/catalog/profiles/goethe-format-b1/B1")).json()
    hoeren_mod = next(m for m in profile["modules"] if m["code"] == "hoeren")
    hoeren_task_id = hoeren_mod["task_types"][0]["tasks"][0]["id"]

    asgn_resp = await client.post(
        f"/v1/classroom/classes/{cls['id']}/assignments",
        json={"task_id": hoeren_task_id, "title": "Hören Teil 1 Hausaufgabe"},
        headers=teacher_headers,
    )
    assert asgn_resp.status_code == 201

    # 4. Student completes the assigned task
    att = (
        await client.post(
            "/v1/practice/attempts",
            json={"task_id": hoeren_task_id, "mode": "practice"},
            headers=student_headers,
        )
    ).json()
    await client.post(
        f"/v1/practice/attempts/{att['id']}/submit-objective",
        json={"answers": {"h1": "B"}},
        headers=student_headers,
    )

    # 5. Export CSV progress report
    csv_resp = await client.get(
        f"/v1/classroom/classes/{cls['id']}/progress.csv",
        headers=teacher_headers,
    )
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    csv_lines = [line.strip() for line in csv_resp.text.strip().splitlines()]
    assert csv_lines[0].startswith("class_name,target_cefr,user_id,student_name")
    assert any("O'quvchi Bobur" in line and "100.0" in line for line in csv_lines[1:])


@pytest.mark.asyncio
async def test_weekly_learning_plan_and_self_only_progress(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998906662200", full_name="Nodira")
    headers = {"Authorization": f"Bearer {token}"}

    plan_resp = await client.post("/v1/learning-plan/weekly", headers=headers)
    assert plan_resp.status_code == 201
    plan = plan_resp.json()
    assert 1 <= len(plan["items"]) <= 5  # only the days left this week

    first_item_id = plan["items"][0]["id"]
    comp = await client.post(f"/v1/learning-plan/items/{first_item_id}/complete", headers=headers)
    assert comp.status_code == 200
    assert comp.json()["completed"] is True

    prog = await client.get("/v1/learning-plan/progress", headers=headers)
    assert prog.status_code == 200
    assert prog.json()["comparison_mode"] == "self_only"


@pytest.mark.asyncio
async def test_auto_get_weekly_plan_and_toggle(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998906663300", full_name="Aziza")
    headers = {"Authorization": f"Bearer {token}"}

    # First GET auto-creates the weekly plan
    p1 = await client.get("/v1/learning-plan/weekly", headers=headers)
    assert p1.status_code == 200
    plan1 = p1.json()
    assert 1 <= len(plan1["items"]) <= 5

    # Second GET returns the exact same active plan
    p2 = await client.get("/v1/learning-plan/weekly", headers=headers)
    assert p2.status_code == 200
    assert p2.json()["id"] == plan1["id"]

    # Toggle item completed False -> True -> False
    item_id = plan1["items"][0]["id"]
    t1 = await client.post(f"/v1/learning-plan/items/{item_id}/toggle", headers=headers)
    assert t1.status_code == 200
    assert t1.json()["completed"] is True

    t2 = await client.post(f"/v1/learning-plan/items/{item_id}/toggle", headers=headers)
    assert t2.status_code == 200
    assert t2.json()["completed"] is False

    # Regenerating archives the old plan and returns a new active one
    regen = await client.post("/v1/learning-plan/weekly", headers=headers)
    assert regen.status_code == 201
    assert regen.json()["id"] != plan1["id"]


@pytest.mark.asyncio
async def test_add_item_to_weekly_plan_deduplicated(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998906664400", full_name="Jasur")
    headers = {"Authorization": f"Bearer {token}"}

    add1 = await client.post(
        "/v1/learning-plan/items",
        json={
            "skill_focus": "Grammatik: Nebensätze",
            "recommended_module": "sprechen",
            "title_uz": "Sprechen (B1): Nebensätze mashqi",
            "description_uz": "Mock natijasi asosida mashq",
            "estimated_minutes": 20,
        },
        headers=headers,
    )
    assert add1.status_code == 201
    added_id = add1.json()["id"]

    plan = await client.get("/v1/learning-plan/weekly", headers=headers)
    assert plan.status_code == 200
    items = plan.json()["items"]
    assert any(it["id"] == added_id for it in items)
    count_before = len(items)

    # Duplicate add returns the existing item without creating a new row
    add2 = await client.post(
        "/v1/learning-plan/items",
        json={
            "skill_focus": "Grammatik: Nebensätze",
            "recommended_module": "sprechen",
            "title_uz": "Sprechen (B1): Nebensätze mashqi",
        },
        headers=headers,
    )
    assert add2.status_code == 201
    assert add2.json()["id"] == added_id

    plan_after = await client.get("/v1/learning-plan/weekly", headers=headers)
    assert len(plan_after.json()["items"]) == count_before
