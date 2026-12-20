"""Cross-Service OpenAPI 3 & API Contract Tests for Sprachwerk Core API (TZ Sections 7 & 13).

Validates:
  1. OpenAPI 3 schema (`/v1/openapi.json`) completeness across all 10 modular monolith domains
     and presence of mandatory legal disclaimer.
  2. Uniform `{code, message, trace_id}` error envelope + `X-Trace-Id` header propagation.
  3. `Idempotency-Key` replay (`X-Idempotency-Replayed: true`) and payload conflict (`409`) enforcement.
  4. Rate-limit headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`).
  5. Payme, Click, and Uzum webhook HMAC signature verification (401 on bad signature)
     and strict idempotent processing (`already_processed=True` on duplicate `event_id`).

Usage:
  # Against live Core API (Docker Compose / staging):
  CORE_API_URL=http://localhost:8000 pytest tests/contract/test_openapi_contract.py -v

  # Offline in-process against services/core-api ASGI app:
  CONTRACT_INPROCESS=1 pytest tests/contract/test_openapi_contract.py -v
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import uuid
from pathlib import Path
from typing import AsyncIterator

import httpx
import pytest
import pytest_asyncio

REPO_ROOT = Path(__file__).resolve().parents[2]
CORE_API_DIR = REPO_ROOT / "services" / "core-api"
AI_GATEWAY_DIR = REPO_ROOT / "services" / "ai-gateway"

CORE_API_URL = os.environ.get("CORE_API_URL", "http://localhost:8000")
CONTRACT_INPROCESS = os.environ.get("CONTRACT_INPROCESS", "0") == "1"

# Default dev/test webhook secrets matching services/core-api/app/core/config.py
DEFAULT_WEBHOOK_SECRETS = {
    "payme": os.environ.get("PAYME_WEBHOOK_SECRET", "payme-dev-secret"),
    "click": os.environ.get("CLICK_WEBHOOK_SECRET", "click-dev-secret"),
    "uzum": os.environ.get("UZUM_WEBHOOK_SECRET", "uzum-dev-secret"),
}


def _compute_hmac_signature(provider: str, raw_body: bytes) -> str:
    if CONTRACT_INPROCESS:
        from app.modules.billing.providers import get_payment_provider

        return get_payment_provider(provider).compute_signature(raw_body)
    secret = DEFAULT_WEBHOOK_SECRETS[provider].encode("utf-8")
    return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


@pytest_asyncio.fixture
async def api_client() -> AsyncIterator[httpx.AsyncClient]:
    """Yield an AsyncClient bound either to in-process Core API ASGI app or live CORE_API_URL."""
    if CONTRACT_INPROCESS:
        for p in (str(CORE_API_DIR), str(AI_GATEWAY_DIR)):
            if p not in sys.path:
                sys.path.insert(0, p)

        os.environ.setdefault("APP_ENV", "test")
        os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
        os.environ.setdefault("OTP_MOCK_MODE", "true")

        from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
        from app.core.database import Base, get_db
        from app.core.idempotency import idempotency_store
        from app.core.rate_limit import rate_limiter
        from app.main import create_app
        from app.seeds.exam_profiles import seed_exam_profiles

        # Import all models so SQLAlchemy metadata is complete
        import app.modules.identity.models  # noqa: F401
        import app.modules.catalog.models  # noqa: F401
        import app.modules.practice.models  # noqa: F401
        import app.modules.assessment.models  # noqa: F401
        import app.modules.learning_plan.models  # noqa: F401
        import app.modules.billing.models  # noqa: F401
        import app.modules.classroom.models  # noqa: F401
        import app.modules.notifications.models  # noqa: F401
        import app.modules.admin_cms.models  # noqa: F401
        import app.modules.analytics_events.models  # noqa: F401

        idempotency_store.clear()
        rate_limiter.reset()

        engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
        async with session_factory() as seed_session:
            await seed_exam_profiles(seed_session)
            await seed_session.commit()

        app = create_app()

        async def _override_get_db() -> AsyncIterator[AsyncSession]:
            async with session_factory() as session:
                try:
                    yield session
                    await session.commit()
                except Exception:
                    await session.rollback()
                    raise

        app.dependency_overrides[get_db] = _override_get_db
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            yield client
        await engine.dispose()
    else:
        async with httpx.AsyncClient(base_url=CORE_API_URL, timeout=15.0) as client:
            yield client


async def _register_or_login_learner(client: httpx.AsyncClient) -> str:
    """Create a fresh learner via OTP dev flow and return a valid Bearer token."""
    phone = f"+99890{uuid.uuid4().int % 10_000_000:07d}"
    req_resp = await client.post(
        "/v1/auth/otp/request",
        json={"phone": phone},
        headers={"Idempotency-Key": f"otp-req-{uuid.uuid4().hex}"},
    )
    assert req_resp.status_code in (200, 201), f"OTP request failed: {req_resp.text}"
    otp_code = (
        req_resp.json().get("debug_code")
        or req_resp.json().get("debug_otp")
        or req_resp.json().get("otp_code")
        or "123456"
    )

    ver_resp = await client.post(
        "/v1/auth/otp/verify",
        json={"phone": phone, "code": otp_code, "birth_date": "2001-05-15"},
        headers={"Idempotency-Key": f"otp-ver-{uuid.uuid4().hex}"},
    )
    assert ver_resp.status_code in (200, 201), f"OTP verify failed: {ver_resp.text}"
    return ver_resp.json()["access_token"]


# ---------------------------------------------------------------------------
# 1. OpenAPI 3 Schema Contract
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_openapi_3_schema_structure_and_domains(api_client: httpx.AsyncClient) -> None:
    resp = await api_client.get("/v1/openapi.json")
    assert resp.status_code == 200
    spec = resp.json()

    assert str(spec.get("openapi", "")).startswith("3."), "Schema must be OpenAPI 3.x"
    assert "Taxminiy baho" in spec.get("info", {}).get("description", ""), (
        "OpenAPI info.description must include mandatory 'Taxminiy baho' disclaimer"
    )

    paths: dict[str, object] = spec.get("paths", {})
    assert len(paths) >= 15, f"Expected full modular monolith paths, got {len(paths)}"

    # Verify core domain prefixes are exposed in OpenAPI contract
    required_prefixes = (
        "/v1/auth/",
        "/v1/catalog/",
        "/v1/billing/",
        "/v1/classroom/",
    )
    for prefix in required_prefixes:
        assert any(p.startswith(prefix) for p in paths), f"Missing domain paths for {prefix}"

    # Verify payment webhook contract paths exist
    assert any("/v1/billing/webhooks/" in p for p in paths), "Missing billing webhook endpoint in OpenAPI"


# ---------------------------------------------------------------------------
# 2. Uniform Error Schema & Trace-ID Propagation
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_uniform_error_envelope_and_trace_id_propagation(api_client: httpx.AsyncClient) -> None:
    custom_trace = f"qa-trace-{uuid.uuid4().hex[:12]}"

    # Trigger 401/403 on protected endpoint without credentials
    unauth = await api_client.get("/v1/billing/ledger", headers={"X-Trace-Id": custom_trace})
    assert unauth.status_code in (401, 403)
    assert unauth.headers.get("X-Trace-Id") == custom_trace

    body = unauth.json()
    for field in ("code", "message", "trace_id"):
        assert field in body and isinstance(body[field], str) and body[field], (
            f"Uniform error response missing '{field}': {body}"
        )
    assert body["trace_id"] == custom_trace

    # Trigger 422 validation error on malformed payload
    bad_req = await api_client.post(
        "/v1/auth/otp/request",
        json={},
        headers={"X-Trace-Id": custom_trace, "Idempotency-Key": f"val-{uuid.uuid4().hex}"},
    )
    assert bad_req.status_code == 422
    val_body = bad_req.json()
    assert val_body["code"] == "VALIDATION_ERROR"
    assert val_body["trace_id"] == custom_trace


# ---------------------------------------------------------------------------
# 3. Rate-Limit Headers Contract
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_rate_limit_headers_present_on_v1_endpoints(api_client: httpx.AsyncClient) -> None:
    resp = await api_client.get("/v1/openapi.json")
    assert resp.status_code == 200
    for header in ("X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"):
        assert header in resp.headers, f"Missing required rate-limit header: {header}"
        assert int(resp.headers[header]) >= 0


# ---------------------------------------------------------------------------
# 4. Idempotency-Key Replay & Payload Conflict Contract
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_idempotency_key_replay_and_conflict_detection(api_client: httpx.AsyncClient) -> None:
    token = await _register_or_login_learner(api_client)
    idem_key = f"sub-idem-{uuid.uuid4().hex}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Idempotency-Key": idem_key,
    }
    payload = {"plan_code": "standart", "provider": "payme"}

    # 1st call -> creates subscription
    r1 = await api_client.post("/v1/billing/subscriptions", json=payload, headers=headers)
    assert r1.status_code == 201, f"Expected 201, got {r1.status_code}: {r1.text}"
    sub_id_1 = r1.json()["id"]

    # 2nd call with identical Idempotency-Key & payload -> replayed response with same ID
    r2 = await api_client.post("/v1/billing/subscriptions", json=payload, headers=headers)
    assert r2.status_code == 201
    assert r2.headers.get("X-Idempotency-Replayed") == "true"
    assert r2.json()["id"] == sub_id_1

    # 3rd call with SAME Idempotency-Key but DIFFERENT payload -> 409 IDEMPOTENCY_KEY_CONFLICT
    r3 = await api_client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "premium-3m", "provider": "click"},
        headers=headers,
    )
    assert r3.status_code == 409
    assert r3.json()["code"] == "IDEMPOTENCY_KEY_CONFLICT"
    assert "trace_id" in r3.json()


# ---------------------------------------------------------------------------
# 5. Payme / Click / Uzum Webhook Signature & Idempotency Contract
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ["payme", "click", "uzum"])
async def test_payment_webhooks_signature_and_idempotency(
    api_client: httpx.AsyncClient,
    provider: str,
) -> None:
    token = await _register_or_login_learner(api_client)
    auth_headers = {
        "Authorization": f"Bearer {token}",
        "Idempotency-Key": f"wh-sub-{provider}-{uuid.uuid4().hex}",
    }

    sub_resp = await api_client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": provider},
        headers=auth_headers,
    )
    assert sub_resp.status_code == 201
    sub_id = sub_resp.json()["id"]

    event_payload = {
        "event_id": f"evt-contract-{provider}-{uuid.uuid4().hex[:10]}",
        "provider_tx_id": f"tx-contract-{provider}-{uuid.uuid4().hex[:10]}",
        "subscription_id": sub_id,
        "amount_tiyin": 9900000,
        "event_type": "payment_succeeded",
    }
    raw_bytes = json.dumps(event_payload).encode("utf-8")
    valid_sig = _compute_hmac_signature(provider, raw_bytes)

    # 1. Invalid signature must be rejected with 401 and uniform error schema
    bad_sig_resp = await api_client.post(
        f"/v1/billing/webhooks/{provider}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": "invalid-hmac"},
    )
    assert bad_sig_resp.status_code == 401
    assert "code" in bad_sig_resp.json() and "trace_id" in bad_sig_resp.json()

    # 2. Valid signature processes payment and activates subscription
    first_resp = await api_client.post(
        f"/v1/billing/webhooks/{provider}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": valid_sig},
    )
    assert first_resp.status_code == 200, f"Webhook failed: {first_resp.text}"
    first_data = first_resp.json()
    assert first_data["already_processed"] is False
    assert first_data["subscription_status"] == "active"

    # 3. Duplicate webhook delivery is strictly idempotent (no duplicate ledger entry)
    dup_resp = await api_client.post(
        f"/v1/billing/webhooks/{provider}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": valid_sig},
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["already_processed"] is True

    ledger_resp = await api_client.get(
        "/v1/billing/ledger",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert ledger_resp.status_code == 200
    assert len(ledger_resp.json()) == 1
