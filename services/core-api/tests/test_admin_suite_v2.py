"""Tests for Sprachwerk Admin Suite v2.0 Pro APIs."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_admin_suite_v2_full_flow(client: AsyncClient, db_session: AsyncSession):
    admin, admin_token = await create_user_and_token(
        db_session,
        phone="+998907778801",
        full_name="Suite Admin",
        roles=[UserRole.SUPER_ADMIN],
    )
    headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Self profile update
    me = await client.patch(
        "/v1/admin/me",
        json={"full_name": "Updated Admin"},
        headers=headers,
    )
    assert me.status_code == 200
    assert me.json()["full_name"] == "Updated Admin"

    # 2. Overview
    ov = await client.get("/v1/admin/overview?days=30", headers=headers)
    assert ov.status_code == 200
    ov_json = ov.json()
    assert "today" in ov_json and "totals" in ov_json and "login_stats" in ov_json and "trends" in ov_json

    # 3. Sessions list
    sess = await client.get("/v1/admin/sessions?range_key=30d", headers=headers)
    assert sess.status_code == 200
    assert "kpis" in sess.json() and "items" in sess.json()

    # 4. API Keys (masked secrets only!)
    keys = await client.get("/v1/admin/api-keys", headers=headers)
    assert keys.status_code == 200
    assert "providers" in keys.json() and "ai_controls" in keys.json()

    # 5. User CRUD + Bonus + Inactive
    created = await client.post(
        "/v1/admin/users",
        json={
            "full_name": "Test Learner",
            "email": "learner-v2@sprachwerk.uz",
            "role": "learner",
            "is_internal": False,
        },
        headers=headers,
    )
    assert created.status_code == 201
    uid = created.json()["id"]

    bonus_add = await client.post(
        f"/v1/admin/users/{uid}/bonus",
        json={"mode": "add", "minutes": 45, "note": "Welcome bonus"},
        headers=headers,
    )
    assert bonus_add.status_code == 200
    assert bonus_add.json()["bonus_minutes"] == 45

    bonus_sub = await client.post(
        f"/v1/admin/users/{uid}/bonus",
        json={"mode": "subtract", "minutes": 15},
        headers=headers,
    )
    assert bonus_sub.status_code == 200
    assert bonus_sub.json()["bonus_minutes"] == 30

    users_v2 = await client.get("/v1/admin/users/v2?q=learner-v2", headers=headers)
    assert users_v2.status_code == 200
    assert users_v2.json()["total"] == 1
    assert users_v2.json()["items"][0]["bonus_minutes"] == 30

    inactive = await client.get("/v1/admin/users/inactive", headers=headers)
    assert inactive.status_code == 200
    assert inactive.json()["kpis"]["total_inactive"] >= 1

    # 6. Analytics: Funnel, Cohorts, Retention
    funnel = await client.get("/v1/admin/analytics/funnel?range_key=30d", headers=headers)
    assert funnel.status_code == 200
    assert len(funnel.json()["steps"]) == 7

    cohorts = await client.get("/v1/admin/analytics/cohorts?granularity=weekly&periods=6", headers=headers)
    assert cohorts.status_code == 200
    assert len(cohorts.json()["rows"]) == 6

    ret = await client.get("/v1/admin/analytics/retention?range_key=7d", headers=headers)
    assert ret.status_code == 200
    assert len(ret.json()["frequency_buckets"]) == 5

    # 7. Safety: block & unblock user
    blk = await client.post(
        f"/v1/admin/safety/users/{uid}/toggle-block",
        json={"is_active": False},
        headers=headers,
    )
    assert blk.status_code == 200
    assert blk.json()["is_active"] is False

    safety = await client.get("/v1/admin/safety", headers=headers)
    assert safety.status_code == 200
    assert safety.json()["blocked_count"] >= 1

    unblk = await client.post(
        f"/v1/admin/safety/users/{uid}/toggle-block",
        json={"is_active": True},
        headers=headers,
    )
    assert unblk.status_code == 200
    assert unblk.json()["is_active"] is True

    # 8. System Health
    health = await client.get("/v1/admin/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["infrastructure"]["database"]["status"] == "online"

    # 9. Broadcast reach + history + Weekly news
    reach = await client.get("/v1/admin/broadcast/reach?segment=inactive", headers=headers)
    assert reach.status_code == 200
    assert "total" in reach.json()

    bc = await client.post(
        "/v1/admin/broadcast",
        json={
            "segment": "inactive",
            "channel": "email",
            "title": "Sinov xabari",
            "message": "Salom, bugun nemis tilini mashq qiling!",
            "test_only": True,
        },
        headers=headers,
    )
    assert bc.status_code == 200
    assert bc.json()["campaign_id"] is not None

    hist = await client.get("/v1/admin/broadcast/history", headers=headers)
    assert hist.status_code == 200
    assert len(hist.json()) >= 1

    news = await client.post(
        "/v1/admin/weekly-news",
        json={"title": "Yangi Audio-Orb", "summary": "8 ta persona yangi portret bilan."},
        headers=headers,
    )
    assert news.status_code == 201

    news_list = await client.get("/v1/admin/weekly-news", headers=headers)
    assert news_list.status_code == 200
    assert len(news_list.json()) >= 1
