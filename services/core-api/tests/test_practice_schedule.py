"""Practice schedule (ADR-005): days per week and minutes per day shape the weekly plan."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.learning_plan import service as plan_service
from app.modules.learning_plan.models import SkillState
from app.modules.learning_plan.service import pick_practice_days
from tests.conftest import create_user_and_token

ME = "/v1/auth/me"
WEEKLY = "/v1/learning-plan/weekly"


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch):
    """Set the UTC time the planner sees. 2026-12-21 is a Monday."""

    def set_time(day: int, hour: int = 7) -> None:
        monkeypatch.setattr(plan_service, "utcnow", lambda: datetime(2026, 12, day, hour, tzinfo=timezone.utc))

    set_time(21)
    return set_time


def _days(plan: dict) -> list[int]:
    return sorted(i["day_of_week"] for i in plan["items"])


@pytest.mark.parametrize(
    ("count", "today", "busy", "expected"),
    [
        (3, 1, set(), [1, 3, 5]),
        (5, 1, set(), [1, 2, 3, 4, 5]),
        (7, 1, set(), [1, 2, 3, 4, 5, 6, 7]),
        (3, 3, set(), [3, 4, 6]),
        (5, 6, set(), [6, 7]),
        (7, 7, set(), [7]),
        (3, 3, {1}, [3, 5]),  # one of the three is already done
        (3, 5, {1, 3, 5}, []),
        (5, 3, {3}, [4, 5, 6, 7]),
    ],
)
def test_days_are_spread_from_today(count: int, today: int, busy: set[int], expected: list[int]):
    assert pick_practice_days(count, today, busy) == expected


@pytest.mark.asyncio
async def test_default_schedule(client: AsyncClient, db_session: AsyncSession, clock):
    _, token = await create_user_and_token(db_session)
    me = (await client.get(ME, headers=_h(token))).json()
    assert (me["practice_days_per_week"], me["daily_practice_minutes"]) == (None, None)
    plan = (await client.get(WEEKLY, headers=_h(token))).json()
    assert _days(plan) == [1, 2, 3, 4, 5]
    assert {i["estimated_minutes"] for i in plan["items"]} == {20}


@pytest.mark.asyncio
async def test_choice_reshapes_plan_and_keeps_finished_work(
    client: AsyncClient, db_session: AsyncSession, clock
):
    _, token = await create_user_and_token(db_session)
    plan = (await client.get(WEEKLY, headers=_h(token))).json()
    done = next(i for i in plan["items"] if i["day_of_week"] == 1)
    await client.post(f"/v1/learning-plan/items/{done['id']}/toggle", headers=_h(token))

    clock(23)  # Wednesday
    saved = await client.patch(
        ME, headers=_h(token), json={"practice_days_per_week": 3, "daily_practice_minutes": 10}
    )
    assert saved.status_code == 200
    assert (saved.json()["practice_days_per_week"], saved.json()["daily_practice_minutes"]) == (3, 10)

    after = (await client.get(WEEKLY, headers=_h(token))).json()
    assert _days(after) == [1, 3, 5]
    kept = [i for i in after["items"] if i["completed"]]
    assert [(i["skill_focus"], i["day_of_week"]) for i in kept] == [(done["skill_focus"], 1)]
    assert {i["estimated_minutes"] for i in after["items"] if not i["completed"]} == {10}

    # Saving something else does not touch the plan.
    await client.patch(ME, headers=_h(token), json={"full_name": "Yangi Ism"})
    assert (await client.get(WEEKLY, headers=_h(token))).json()["id"] == after["id"]


@pytest.mark.asyncio
async def test_saving_schedule_first_does_not_create_an_extra_plan(
    client: AsyncClient, db_session: AsyncSession, clock
):
    clock(26)  # Saturday
    _, token = await create_user_and_token(db_session)
    await client.patch(ME, headers=_h(token), json={"practice_days_per_week": 7, "daily_practice_minutes": 5})
    plan = (await client.get(WEEKLY, headers=_h(token))).json()
    # A newcomer has no missed days behind them.
    assert _days(plan) == [6, 7]


@pytest.mark.asyncio
async def test_weak_skills_repeat_weakest_first(client: AsyncClient, db_session: AsyncSession, clock):
    uid, token = await create_user_and_token(db_session)
    for i in range(5):
        db_session.add(SkillState(user_id=uuid.UUID(uid), skill_key=f"s{i}", mastery_score=10 * (i + 1)))
    await db_session.commit()
    await client.patch(ME, headers=_h(token), json={"practice_days_per_week": 7})
    items = (await client.get(WEEKLY, headers=_h(token))).json()["items"]
    assert [i["skill_focus"] for i in items] == ["s0", "s1", "s2", "s3", "s4", "s0", "s1"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "body",
    [{"practice_days_per_week": 0}, {"practice_days_per_week": 8}, {"daily_practice_minutes": 4},
     {"daily_practice_minutes": 61}],
)
async def test_invalid_schedule_is_refused(client: AsyncClient, db_session: AsyncSession, body: dict):
    _, token = await create_user_and_token(db_session)
    assert (await client.patch(ME, headers=_h(token), json=body)).status_code == 422


@pytest.mark.asyncio
async def test_week_follows_tashkent_time(client: AsyncClient, db_session: AsyncSession, clock):
    clock(27, hour=20)  # Sunday evening in UTC is already Monday in Tashkent
    _, token = await create_user_and_token(db_session)
    plan = (await client.get(WEEKLY, headers=_h(token))).json()
    assert plan["week_start_date"] == "2026-12-28"
    assert _days(plan) == [1, 2, 3, 4, 5]


@pytest.mark.asyncio
async def test_dashboard_counts_this_week(client: AsyncClient, db_session: AsyncSession, clock):
    _, token = await create_user_and_token(db_session)
    url = "/v1/practice/dashboard"
    before = (await client.get(url, headers=_h(token))).json()
    assert (before["weekly_completed"], before["weekly_target"]) == (0, 5)  # no plan yet: default

    await client.patch(ME, headers=_h(token), json={"practice_days_per_week": 3})
    plan = (await client.get(WEEKLY, headers=_h(token))).json()
    await client.post(f"/v1/learning-plan/items/{plan['items'][0]['id']}/toggle", headers=_h(token))
    after = (await client.get(url, headers=_h(token))).json()
    assert (after["weekly_completed"], after["weekly_target"]) == (1, 3)


@pytest.mark.asyncio
async def test_added_exercise_takes_the_next_free_day(client: AsyncClient, db_session: AsyncSession, clock):
    _, token = await create_user_and_token(db_session)
    await client.patch(ME, headers=_h(token), json={"practice_days_per_week": 3})
    added = await client.post(
        "/v1/learning-plan/items", headers=_h(token),
        json={"skill_focus": "Nebensätze", "recommended_module": "sprechen", "title_uz": "Nebensätze"},
    )
    assert added.json()["day_of_week"] == 2
