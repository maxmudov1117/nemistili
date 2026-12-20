"""Tests for Core infrastructure (Idempotency-Key, Rate-Limit, Error schema, PII masking) and Admin/CMS/Analytics."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import mask_pii_dict, mask_pii_text
from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_idempotency_key_replay_and_conflict(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998907771100")
    headers = {
        "Authorization": f"Bearer {token}",
        "Idempotency-Key": "idem-plan-001",
    }

    r1 = await client.post("/v1/learning-plan/weekly", headers=headers)
    assert r1.status_code == 201
    assert r1.headers.get("X-Idempotency-Replayed") is None

    # Same key + same payload -> replayed identical response
    r2 = await client.post("/v1/learning-plan/weekly", headers=headers)
    assert r2.status_code == 201
    assert r2.headers.get("X-Idempotency-Replayed") == "true"
    assert r2.json()["id"] == r1.json()["id"]

    # Same key + different body on another mutating endpoint
    ev_headers = {"Authorization": f"Bearer {token}", "Idempotency-Key": "idem-ev-1"}
    e1 = await client.post("/v1/analytics/events", json={"event_name": "lesson_started"}, headers=ev_headers)
    assert e1.status_code == 201

    e_conflict = await client.post(
        "/v1/analytics/events",
        json={"event_name": "different_payload"},
        headers=ev_headers,
    )
    assert e_conflict.status_code == 409
    assert e_conflict.json()["code"] == "IDEMPOTENCY_KEY_CONFLICT"
    assert "trace_id" in e_conflict.json()


@pytest.mark.asyncio
async def test_health_metrics_rate_limit_headers_and_openapi(client: AsyncClient):
    health = await client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    exams = await client.get("/v1/catalog/exams")
    assert "X-RateLimit-Limit" in exams.headers
    assert "X-RateLimit-Remaining" in exams.headers
    assert "X-RateLimit-Reset" in exams.headers
    assert "X-Trace-Id" in exams.headers

    metrics = await client.get("/metrics")
    assert metrics.status_code == 200
    assert "http_requests_total" in metrics.text

    openapi = await client.get("/v1/openapi.json")
    assert openapi.status_code == 200
    assert openapi.json()["openapi"].startswith("3.")


def test_pii_masking_in_logs():
    masked_text = mask_pii_text("OTP sent to +998901234567 and user@example.uz")
    assert "+998901234567" not in masked_text
    assert "user@example.uz" not in masked_text

    masked_dict = mask_pii_dict({"phone": "+998901234567", "email": "aziz@test.uz", "full_name": "Azizbek"})
    assert masked_dict["phone"] != "+998901234567"
    assert masked_dict["email"] != "aziz@test.uz"
    assert masked_dict["full_name"] != "Azizbek"


@pytest.mark.asyncio
async def test_admin_cms_prompts_flags_audit_and_ai_quality(client: AsyncClient, db_session: AsyncSession):
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998907779999",
        full_name="Super Admin",
        roles=[UserRole.SUPER_ADMIN],
    )
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Create versioned prompts
    p1 = await client.post(
        "/v1/admin/prompts",
        json={"prompt_key": "schreiben_b1", "module_code": "schreiben", "system_prompt": "Bewerte B1 E-Mail streng."},
        headers=headers,
    )
    assert p1.status_code == 201
    assert p1.json()["version_number"] == 1

    p2 = await client.post(
        "/v1/admin/prompts",
        json={"prompt_key": "schreiben_b1", "module_code": "schreiben", "system_prompt": "Bewerte B1 E-Mail v2."},
        headers=headers,
    )
    assert p2.status_code == 201
    assert p2.json()["version_number"] == 2

    # Feature flag upsert
    flag = await client.put(
        "/v1/admin/feature-flags",
        json={"key": "voice_realtime_beta", "enabled": True, "rollout_percent": 50},
        headers=headers,
    )
    assert flag.status_code == 200
    assert flag.json()["enabled"] is True

    # Audit logs recorded
    audits = await client.get("/v1/admin/audit-logs", headers=headers)
    assert audits.status_code == 200
    assert len(audits.json()) >= 3

    # AI quality monitoring summary
    summary = await client.get("/v1/admin/ai-quality/summary", headers=headers)
    assert summary.status_code == 200
    assert "calibration" in summary.json()
    assert "telemetry" in summary.json()
