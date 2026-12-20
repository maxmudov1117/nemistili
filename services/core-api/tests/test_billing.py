"""Tests for Billing module: Subscription state machine, Payme/Click/Uzum idempotent webhooks, immutable Ledger, PromoCodes, B2B Licenses."""

from __future__ import annotations

import json
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.billing.models import LedgerEntry
from app.modules.billing.providers import get_payment_provider
from app.modules.identity.models import UserRole
from tests.conftest import create_user_and_token


@pytest.mark.asyncio
async def test_subscription_state_machine_and_invalid_transitions(
    client: AsyncClient, db_session: AsyncSession
):
    _, learner_token = await create_user_and_token(db_session, phone="+998905551100")
    _, admin_token = await create_user_and_token(
        db_session,
        phone="+998905551101",
        roles=[UserRole.SUPER_ADMIN],
    )
    learner_headers = {"Authorization": f"Bearer {learner_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Create subscription -> starts in `active` (trial_days=0) or `trial`
    sub_resp = await client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": "payme"},
        headers=learner_headers,
    )
    assert sub_resp.status_code == 201
    sub = sub_resp.json()
    assert sub["status"] in {"trial", "active"}

    # Illegal transition: active/trial -> past_due directly must fail 400
    bad_tr = await client.post(
        f"/v1/billing/subscriptions/{sub['id']}/transition",
        json={"target_status": "past_due"},
        headers=admin_headers,
    )
    assert bad_tr.status_code == 400
    assert bad_tr.json()["code"] == "INVALID_SUBSCRIPTION_TRANSITION"

    # Legal state machine chain: active -> grace -> past_due -> canceled
    chain = ["active", "grace", "past_due", "canceled"] if sub["status"] == "trial" else ["grace", "past_due", "canceled"]
    for next_state in chain:
        tr = await client.post(
            f"/v1/billing/subscriptions/{sub['id']}/transition",
            json={"target_status": next_state},
            headers=admin_headers,
        )
        assert tr.status_code == 200
        assert tr.json()["status"] == next_state


@pytest.mark.asyncio
@pytest.mark.parametrize("provider_name", ["payme", "click", "uzum"])
async def test_payment_webhook_signature_and_idempotency(
    client: AsyncClient,
    db_session: AsyncSession,
    provider_name: str,
):
    _, learner_token = await create_user_and_token(
        db_session, phone=f"+99890555{hash(provider_name) % 9000 + 1000}"
    )
    headers = {"Authorization": f"Bearer {learner_token}"}

    sub = (
        await client.post(
            "/v1/billing/subscriptions",
            json={"plan_code": "premium-3m", "provider": provider_name},
            headers=headers,
        )
    ).json()

    payload_dict = {
        "event_id": f"evt-{provider_name}-001",
        "provider_tx_id": f"tx-{provider_name}-999",
        "subscription_id": sub["id"],
        "amount_tiyin": 9900000,
        "event_type": "payment_succeeded",
    }
    raw_bytes = json.dumps(payload_dict).encode("utf-8")
    valid_sig = get_payment_provider(provider_name).compute_signature(raw_bytes)

    # 1. Invalid signature -> 401
    bad_resp = await client.post(
        f"/v1/billing/webhooks/{provider_name}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": "bad-sig"},
    )
    assert bad_resp.status_code == 401

    # 2. Valid signature -> processes payment, activates subscription, creates 1 LedgerEntry
    ok_resp = await client.post(
        f"/v1/billing/webhooks/{provider_name}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": valid_sig},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["already_processed"] is False
    assert ok_resp.json()["subscription_status"] == "active"
    assert ok_resp.json()["ledger_entry_id"] is not None

    # 3. Duplicate webhook -> idempotent replay (already_processed=True, NO duplicate LedgerEntry)
    dup_resp = await client.post(
        f"/v1/billing/webhooks/{provider_name}",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": valid_sig},
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["already_processed"] is True

    ledger = (await client.get("/v1/billing/ledger", headers=headers)).json()
    assert len(ledger) == 1
    assert ledger[0]["amount_tiyin"] == 9900000


@pytest.mark.asyncio
async def test_ledger_entry_is_immutable(db_session: AsyncSession):
    entry = LedgerEntry(
        user_id=uuid.uuid4(),
        provider="payme",
        provider_tx_id="tx-immutable-1",
        entry_type="charge",
        amount_tiyin=9900000,
        currency="UZS",
    )
    db_session.add(entry)
    await db_session.commit()
    entry_id = entry.id

    # Attempt to mutate LedgerEntry must raise ValueError
    entry.amount_tiyin = 100
    with pytest.raises(ValueError, match="immutable"):
        await db_session.flush()
    await db_session.rollback()

    # Attempt to delete LedgerEntry must raise ValueError
    loaded = (await db_session.execute(select(LedgerEntry).where(LedgerEntry.id == entry_id))).scalar_one()
    await db_session.delete(loaded)
    with pytest.raises(ValueError, match="immutable"):
        await db_session.flush()
    await db_session.rollback()


@pytest.mark.asyncio
async def test_promo_code_and_b2b_license_seat_limits(client: AsyncClient, db_session: AsyncSession):
    u1_id, u1_token = await create_user_and_token(db_session, phone="+998905559901")
    u2_id, _ = await create_user_and_token(db_session, phone="+998905559902")
    _, admin_token = await create_user_and_token(
        db_session, phone="+998905559903", roles=[UserRole.SUPER_ADMIN]
    )
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Promo code
    promo = await client.post(
        "/v1/billing/promo-codes",
        json={"code": "NAVRUZ20", "discount_percent": 20, "max_redemptions": 10},
        headers=admin_headers,
    )
    assert promo.status_code == 201

    sub = await client.post(
        "/v1/billing/subscriptions",
        json={"plan_code": "standart", "provider": "click", "promo_code": "NAVRUZ20"},
        headers={"Authorization": f"Bearer {u1_token}"},
    )
    assert sub.status_code == 201
    assert sub.json()["promo_code_applied"] == "NAVRUZ20"

    # B2B License with 1 seat (using premium-3m plan)
    lic = (
        await client.post(
            "/v1/billing/licenses",
            json={"school_id": str(uuid.uuid4()), "plan_code": "premium-3m", "total_seats": 1},
            headers=admin_headers,
        )
    ).json()
    ok_seat = await client.post(
        f"/v1/billing/licenses/{lic['id']}/assign",
        json={"user_id": u1_id},
        headers=admin_headers,
    )
    assert ok_seat.status_code == 200

    # Assigning 2nd seat on a 1-seat license -> 409 LICENSE_SEATS_FULL
    full_seat = await client.post(
        f"/v1/billing/licenses/{lic['id']}/assign",
        json={"user_id": u2_id},
        headers=admin_headers,
    )
    assert full_seat.status_code == 409
    assert full_seat.json()["code"] == "LICENSE_SEATS_FULL"
