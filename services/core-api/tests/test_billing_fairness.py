"""Early renewals keep paid days, and a receipt counts only once."""

from __future__ import annotations

import asyncio
import os
import uuid
from datetime import timedelta, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.billing.models import LedgerEntry, ManualPaymentReceipt, Plan, Subscription
from app.modules.billing.service import BillingService
from app.modules.identity.models import User
from tests.conftest import create_user_and_token


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _receipt(user_id: uuid.UUID, plan: Plan) -> ManualPaymentReceipt:
    return ManualPaymentReceipt(
        user_id=user_id, plan_id=plan.id, amount_tiyin=plan.price_tiyin, card_number_snapshot="",
        receipt_object_key="k", receipt_content_type="image/png", status="pending",
    )


async def _pay(db: AsyncSession, user_id: uuid.UUID, plan_code: str) -> None:
    billing = BillingService(db)
    receipt = _receipt(user_id, await billing.get_plan_by_code(plan_code))
    db.add(receipt)
    await db.flush()
    await billing.approve_manual_receipt(receipt.id)
    await db.commit()


async def _days_left(db: AsyncSession, user_id: uuid.UUID) -> int:
    info = await BillingService(db).get_active_subscription_for_user(user_id)
    assert info is not None
    end = max(
        s.current_period_end.replace(tzinfo=timezone.utc)
        for s in (await db.execute(select(Subscription).where(Subscription.user_id == user_id))).scalars()
        if s.status == "active"
    )
    return round((end - utcnow()).total_seconds() / 86400)


# ── Renewal ──────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_early_renewal_adds_to_remaining_days(db_session: AsyncSession):
    uid = uuid.UUID((await create_user_and_token(db_session))[0])
    await _pay(db_session, uid, "standart")
    assert await _days_left(db_session, uid) == 30
    await _pay(db_session, uid, "standart")
    assert await _days_left(db_session, uid) == 60


@pytest.mark.asyncio
async def test_renewal_after_expiry_starts_today(db_session: AsyncSession):
    uid = uuid.UUID((await create_user_and_token(db_session))[0])
    await _pay(db_session, uid, "standart")
    sub = (await db_session.execute(select(Subscription))).scalar_one()
    sub.current_period_end = utcnow() - timedelta(days=5)
    await db_session.commit()
    await _pay(db_session, uid, "standart")
    assert await _days_left(db_session, uid) == 30


@pytest.mark.asyncio
@pytest.mark.parametrize("plan_code", ["freemium", "standart"])
async def test_unpaid_subscription_days_are_not_added(
    client: AsyncClient, db_session: AsyncSession, plan_code: str
):
    """Anyone can create these through the API without paying."""
    uid_str, token = await create_user_and_token(db_session)
    r = await client.post(
        "/v1/billing/subscriptions", headers=_h(token), json={"plan_code": plan_code, "provider": "payme"}
    )
    assert r.status_code == 201
    await _pay(db_session, uuid.UUID(uid_str), "standart")
    assert await _days_left(db_session, uuid.UUID(uid_str)) == 30


@pytest.mark.asyncio
async def test_paid_days_survive_a_newer_unpaid_subscription(client: AsyncClient, db_session: AsyncSession):
    uid_str, token = await create_user_and_token(db_session)
    uid = uuid.UUID(uid_str)
    await _pay(db_session, uid, "standart")
    await client.post(
        "/v1/billing/subscriptions", headers=_h(token), json={"plan_code": "standart", "provider": "payme"}
    )
    await _pay(db_session, uid, "standart")
    assert await _days_left(db_session, uid) == 60


# ── Receipt approved twice at the same moment ────────────────────────────


@pytest.mark.asyncio
@pytest.mark.skipif(not os.environ.get("TEST_POSTGRES_URL"), reason="needs row locks (PostgreSQL)")
async def test_concurrent_approval_counts_once_on_postgres():
    engine = create_async_engine(os.environ["TEST_POSTGRES_URL"])
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False, autoflush=False)
    try:
        async with factory() as db:
            user = User(phone=f"+99800{uuid.uuid4().int % 10**7:07d}", roles=["learner"], data_region="test")
            plan = Plan(
                code=f"topup-{uuid.uuid4().hex[:8]}", name="Top-up", tier="topup", price_tiyin=100,
                features_json={"is_topup": True, "bonus_minutes": 60},
            )
            db.add_all([user, plan])
            await db.flush()
            same, other = _receipt(user.id, plan), _receipt(user.id, plan)
            db.add_all([same, other])
            await db.commit()

        async def approve(receipt_id: uuid.UUID) -> str:
            async with factory() as db:
                try:
                    await BillingService(db).approve_manual_receipt(receipt_id)
                    await asyncio.sleep(0.3)  # keep the transaction open so both really overlap
                    await db.commit()
                    return "ok"
                except AppError as exc:
                    await db.rollback()
                    return exc.code

        results = await asyncio.gather(approve(same.id), approve(same.id), approve(other.id))
        assert sorted(results) == ["RECEIPT_ALREADY_PROCESSED", "ok", "ok"]
        async with factory() as db:
            # Two receipts were paid, so exactly two top-ups, and neither overwrote the other.
            minutes = (await db.execute(select(User.bonus_minutes).where(User.id == user.id))).scalar_one()
            charges = (
                await db.execute(select(func.count(LedgerEntry.id)).where(LedgerEntry.user_id == user.id))
            ).scalar_one()
        assert (minutes, charges) == (120, 2)
    finally:
        await engine.dispose()
