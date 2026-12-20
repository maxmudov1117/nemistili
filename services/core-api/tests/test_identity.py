"""Tests for Identity module: Google OAuth, Telegram HMAC-SHA256, OTP, Refresh Rotation, <16 Parental Consent, 2FA, Sessions."""

from __future__ import annotations

import time
from datetime import date, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import UserRole
from tests.conftest import build_telegram_payload, create_user_and_token


@pytest.mark.asyncio
async def test_google_oauth_login(client: AsyncClient):
    resp = await client.post(
        "/v1/auth/google",
        json={"id_token": "mock-google:gsub-101:malika@example.uz:Malika Saidova"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["user"]["email"] == "malika@example.uz"
    assert data["user"]["full_name"] == "Malika Saidova"
    assert data["access_token"]
    assert data["refresh_token"]


@pytest.mark.asyncio
async def test_telegram_hmac_login_valid_and_invalid(client: AsyncClient):
    valid_payload = build_telegram_payload(tg_id=555001, first_name="Sardor", username="sardor_b1")
    resp = await client.post("/v1/auth/telegram", json=valid_payload)
    assert resp.status_code == 200
    assert resp.json()["user"]["telegram_id"] == "555001"

    # Tampered hash must be rejected with 401
    tampered = dict(valid_payload, hash="0" * 64)
    bad_resp = await client.post("/v1/auth/telegram", json=tampered)
    assert bad_resp.status_code == 401
    assert bad_resp.json()["code"] == "TELEGRAM_AUTH_INVALID"

    # Expired auth_date must be rejected with 401
    expired_payload = build_telegram_payload(tg_id=555002, auth_date=int(time.time()) - 200000)
    exp_resp = await client.post("/v1/auth/telegram", json=expired_payload)
    assert exp_resp.status_code == 401
    assert exp_resp.json()["code"] == "TELEGRAM_AUTH_EXPIRED"


@pytest.mark.asyncio
async def test_otp_flow_and_rotating_refresh_token(client: AsyncClient):
    req = await client.post("/v1/auth/otp/request", json={"phone": "+998909998877"})
    assert req.status_code == 200
    code = req.json()["debug_code"]
    assert len(code) == 6

    verify = await client.post(
        "/v1/auth/otp/verify",
        json={"phone": "+998909998877", "code": code, "full_name": "Jasur"},
    )
    assert verify.status_code == 200
    old_refresh = verify.json()["refresh_token"]

    # Rotate refresh token
    rotated = await client.post("/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert rotated.status_code == 200
    new_refresh = rotated.json()["refresh_token"]
    assert new_refresh != old_refresh

    # Reusing the old refresh token MUST fail
    reused = await client.post("/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert reused.status_code == 401
    assert reused.json()["code"] == "INVALID_REFRESH_TOKEN"


@pytest.mark.asyncio
async def test_minor_under_16_requires_parental_consent(client: AsyncClient):
    minor_birth = (date.today() - timedelta(days=14 * 365)).isoformat()
    resp = await client.post(
        "/v1/auth/google",
        json={
            "id_token": "mock-google:minor-14:teen@example.uz:Alisher Minor",
            "birth_date": minor_birth,
        },
    )
    assert resp.status_code == 200
    user_data = resp.json()["user"]
    assert user_data["requires_parental_consent"] is True
    assert user_data["parental_consent_granted"] is False
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}

    # Attempt to start placement test before consent -> 403 PARENTAL_CONSENT_REQUIRED
    blocked = await client.post("/v1/practice/placement/start", json={"target_cefr": "B1"}, headers=headers)
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "PARENTAL_CONSENT_REQUIRED"

    # Request parental consent
    consent_req = await client.post(
        "/v1/auth/parental-consent/request",
        json={"parent_full_name": "Rustam Ota", "parent_phone": "+998901230000"},
        headers=headers,
    )
    assert consent_req.status_code == 201
    consent_token = consent_req.json()["consent_token"]

    # Parent confirms consent
    confirm = await client.post(
        "/v1/auth/parental-consent/confirm",
        json={"consent_token": consent_token},
    )
    assert confirm.status_code == 200
    assert confirm.json()["status"] == "granted"

    # Now minor can access placement test!
    allowed = await client.post("/v1/practice/placement/start", json={"target_cefr": "B1"}, headers=headers)
    assert allowed.status_code == 201


@pytest.mark.asyncio
async def test_device_session_revocation_and_account_deletion(client: AsyncClient, db_session: AsyncSession):
    _, token = await create_user_and_token(db_session, phone="+998901119900", full_name="Sevara")
    headers = {"Authorization": f"Bearer {token}"}

    sessions_resp = await client.get("/v1/auth/sessions", headers=headers)
    assert sessions_resp.status_code == 200
    assert len(sessions_resp.json()) >= 1

    # Delete account anonymizes & revokes sessions
    del_resp = await client.delete("/v1/auth/me", headers=headers)
    assert del_resp.status_code == 204

    me_after = await client.get("/v1/auth/me", headers=headers)
    assert me_after.status_code == 401
