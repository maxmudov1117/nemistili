"""Admin panel password (ADR-004): enforced by the server for every admin request."""

from __future__ import annotations

import asyncio
import os
import uuid
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.admin_cms.models import AdminAuditLog
from app.modules.identity.admin_password import AdminPasswordService, reset_admin_password
from app.modules.identity.models import DeviceSession, User, UserRole
from tests.conftest import create_user_and_token

GOOD = "unit-test-Password-1"
URL = "/v1/auth/admin-password"
ADMIN_URL = "/v1/admin/users"


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _admin(db: AsyncSession, role: UserRole = UserRole.SUPER_ADMIN, phone: str = "+998901110001"):
    uid, token = await create_user_and_token(db, phone=phone, roles=[role], admin_unlocked=False)
    return uuid.UUID(uid), token


async def _user(db: AsyncSession, uid: uuid.UUID) -> User:
    return (await db.execute(select(User).where(User.id == uid))).scalar_one()


@pytest.mark.asyncio
@pytest.mark.parametrize("role", [UserRole.SUPER_ADMIN, UserRole.SUPPORT])
async def test_admin_requests_need_the_password(client: AsyncClient, db_session: AsyncSession, role: UserRole):
    uid, token = await _admin(db_session, role)
    blocked = await client.get(ADMIN_URL, headers=_h(token))
    assert (blocked.status_code, blocked.json()["code"]) == (403, "ADMIN_PASSWORD_REQUIRED")
    assert (await client.get(URL, headers=_h(token))).json() == {
        "password_set": False, "unlocked": False, "locked_until": None,
    }

    assert (await client.post(URL, headers=_h(token), json={"new_password": GOOD})).status_code == 200
    assert (await client.get(ADMIN_URL, headers=_h(token))).status_code == 200
    stored = (await _user(db_session, uid)).admin_password_hash
    assert stored.startswith("scrypt$") and GOOD not in stored


@pytest.mark.asyncio
async def test_every_admin_route_is_locked(client: AsyncClient, db_session: AsyncSession):
    """A new admin endpoint must not be able to skip the password by accident."""
    _, token = await _admin(db_session)
    paths = [
        p for p, ops in client._transport.app.openapi()["paths"].items()
        if p.startswith("/v1/admin/") and "get" in ops and "{" not in p
    ]
    assert len(paths) > 10
    for path in paths:
        r = await client.get(path, headers=_h(token))
        assert r.json().get("code") == "ADMIN_PASSWORD_REQUIRED", path


@pytest.mark.asyncio
async def test_unlock_is_per_device_and_expires(client: AsyncClient, db_session: AsyncSession):
    uid, token = await _admin(db_session)
    await client.post(URL, headers=_h(token), json={"new_password": GOOD})

    session = (await db_session.execute(select(DeviceSession))).scalar_one()
    session.admin_verified_at = utcnow() - timedelta(hours=8, minutes=1)
    await db_session.commit()
    assert (await client.get(ADMIN_URL, headers=_h(token))).json()["code"] == "ADMIN_PASSWORD_REQUIRED"

    ok = await client.post(f"{URL}/verify", headers=_h(token), json={"password": GOOD})
    assert ok.status_code == 200 and ok.json()["unlocked"] is True
    assert (await client.get(ADMIN_URL, headers=_h(token))).status_code == 200

    # A second login of the same admin starts locked.
    from app.modules.identity.service import IdentityService

    pair = await IdentityService(db_session)._create_session_and_tokens(
        user=await _user(db_session, uid), device_name="other", ip_address=None, user_agent=None
    )
    await db_session.commit()
    assert (await client.get(ADMIN_URL, headers=_h(pair.access_token))).status_code == 403


@pytest.mark.asyncio
async def test_five_wrong_passwords_lock_admin_access(client: AsyncClient, db_session: AsyncSession):
    uid, token = await _admin(db_session)
    await client.post(URL, headers=_h(token), json={"new_password": GOOD})
    for _ in range(4):
        r = await client.post(f"{URL}/verify", headers=_h(token), json={"password": "wrong"})
        # 403, not 401: the web client retries 401 once, which would count twice.
        assert (r.status_code, r.json()["code"]) == (403, "ADMIN_PASSWORD_INVALID")
    fifth = await client.post(f"{URL}/verify", headers=_h(token), json={"password": "wrong"})
    assert (fifth.status_code, fifth.json()["code"]) == (429, "ADMIN_PASSWORD_LOCKED")

    # The right password does not help while locked, and an unlocked session is closed too.
    right = await client.post(f"{URL}/verify", headers=_h(token), json={"password": GOOD})
    assert right.json()["code"] == "ADMIN_PASSWORD_LOCKED"
    assert (await client.get(ADMIN_URL, headers=_h(token))).status_code == 403

    (await _user(db_session, uid)).admin_password_locked_until = utcnow() - timedelta(seconds=1)
    await db_session.commit()
    assert (await client.post(f"{URL}/verify", headers=_h(token), json={"password": GOOD})).status_code == 200


@pytest.mark.asyncio
async def test_change_needs_current_password_and_locks_other_devices(
    client: AsyncClient, db_session: AsyncSession
):
    uid, token = await _admin(db_session)
    await client.post(URL, headers=_h(token), json={"new_password": GOOD})
    other = DeviceSession(
        user_id=uid, refresh_token_hash="x", refresh_token_expires_at=utcnow(),
        last_active_at=utcnow(), admin_verified_at=utcnow(),
    )
    db_session.add(other)
    await db_session.commit()

    new = "another-Password-2"
    for body in ({"new_password": new}, {"new_password": new, "current_password": "wrong"}):
        r = await client.post(URL, headers=_h(token), json=body)
        assert (r.status_code, r.json()["code"]) == (403, "ADMIN_PASSWORD_INVALID")
    ok = await client.post(URL, headers=_h(token), json={"new_password": new, "current_password": GOOD})
    assert ok.status_code == 200
    assert (await client.get(ADMIN_URL, headers=_h(token))).status_code == 200
    await db_session.refresh(other)
    assert other.admin_verified_at is None


@pytest.mark.asyncio
async def test_short_password_and_non_admins_are_refused(client: AsyncClient, db_session: AsyncSession):
    uid, token = await _admin(db_session)
    short = await client.post(URL, headers=_h(token), json={"new_password": "short"})
    assert (short.status_code, short.json()["code"]) == (422, "ADMIN_PASSWORD_TOO_SHORT")
    assert "short" not in short.text
    assert (await _user(db_session, uid)).admin_password_hash is None

    _, learner = await create_user_and_token(db_session, phone="+998901110002")
    for r in (
        await client.get(URL, headers=_h(learner)),
        await client.post(URL, headers=_h(learner), json={"new_password": GOOD}),
        await client.post(f"{URL}/verify", headers=_h(learner), json={"password": GOOD}),
    ):
        assert (r.status_code, r.json()["code"]) == (403, "FORBIDDEN")
    assert (await client.get(URL)).status_code == 401


@pytest.mark.asyncio
async def test_reset_command_and_audit_log(client: AsyncClient, db_session: AsyncSession):
    uid, token = await _admin(db_session)
    await client.post(URL, headers=_h(token), json={"new_password": GOOD})
    await client.post(f"{URL}/verify", headers=_h(token), json={"password": "wrong"})
    user = await _user(db_session, uid)
    user.email = "admin@example.com"
    await db_session.commit()

    assert await reset_admin_password(db_session, "ADMIN@example.com ") is True
    assert await reset_admin_password(db_session, "nobody@example.com") is False
    await db_session.commit()
    assert (await client.get(ADMIN_URL, headers=_h(token))).status_code == 403
    assert (await client.get(URL, headers=_h(token))).json()["password_set"] is False

    logs = (await db_session.execute(select(AdminAuditLog))).scalars().all()
    assert {"admin_password.set", "admin_password.failed", "admin_password.reset"} <= {x.action for x in logs}
    assert all(GOOD not in str(x.details_json) and "wrong" not in str(x.details_json) for x in logs)


@pytest.mark.asyncio
async def test_teacher_routes_do_not_ask_for_it(client: AsyncClient, db_session: AsyncSession):
    _, token = await _admin(db_session, UserRole.TEACHER)
    r = await client.get("/v1/classroom/classes", headers=_h(token))
    assert r.json() == [] or r.status_code != 403


@pytest.mark.asyncio
@pytest.mark.skipif(not os.environ.get("TEST_POSTGRES_URL"), reason="needs row locks (PostgreSQL)")
async def test_parallel_guesses_are_all_counted_on_postgres():
    engine = create_async_engine(os.environ["TEST_POSTGRES_URL"], pool_size=12)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False, autoflush=False)
    try:
        async with factory() as db:
            user = User(phone=f"+99801{uuid.uuid4().int % 10**7:07d}", roles=["super_admin"], data_region="test")
            db.add(user)
            await db.flush()
            session = DeviceSession(
                user_id=user.id, refresh_token_hash=uuid.uuid4().hex,
                refresh_token_expires_at=utcnow(), last_active_at=utcnow(),
            )
            db.add(session)
            await db.flush()
            await AdminPasswordService(db).set_password(user, session, GOOD, None)
            await db.commit()

        async def guess() -> str:
            async with factory() as db:
                u = (await db.execute(select(User).where(User.id == user.id))).scalar_one()
                s = (await db.execute(select(DeviceSession).where(DeviceSession.id == session.id))).scalar_one()
                try:
                    await AdminPasswordService(db).verify(u, s, "wrong")
                    return "ok"
                except AppError as exc:
                    await db.rollback()
                    return exc.code

        codes = await asyncio.gather(*(guess() for _ in range(10)))
        assert sorted(codes) == ["ADMIN_PASSWORD_INVALID"] * 4 + ["ADMIN_PASSWORD_LOCKED"] * 6
    finally:
        await engine.dispose()
