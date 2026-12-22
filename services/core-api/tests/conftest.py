"""Pytest fixtures for Sprachwerk Core API using fast async in-memory SQLite."""

from __future__ import annotations

import hashlib
import hmac
import os
import time
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Configure test environment before importing app modules
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["OTP_MOCK_MODE"] = "true"
os.environ["CELERY_TASK_ALWAYS_EAGER"] = "true"

from app.core.config import get_settings  # noqa: E402
from app.core.database import Base, get_db, utcnow  # noqa: E402
from app.core.idempotency import idempotency_store  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.main import create_app  # noqa: E402
from app.modules.identity.models import UserRole  # noqa: E402
from app.modules.identity.service import IdentityService  # noqa: E402
from app.seeds.exam_profiles import seed_exam_profiles  # noqa: E402


@pytest_asyncio.fixture(scope="function")
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", connect_args={"check_same_thread": False})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        await seed_exam_profiles(session)
        await session.commit()
        yield session

    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    idempotency_store.clear()
    rate_limiter.reset()
    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        try:
            yield db_session
            await db_session.commit()
        except Exception:
            await db_session.rollback()
            raise

    app.dependency_overrides[get_db] = _override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


async def create_user_and_token(
    db_session: AsyncSession,
    phone: str = "+998901112233",
    full_name: str = "Aziz Karimov",
    roles: list[UserRole] | None = None,
    admin_unlocked: bool = True,
) -> tuple[str, str]:
    """Create a user via IdentityService and return (user_id, access_token)."""
    svc = IdentityService(db_session)
    otp = await svc.request_otp(phone)
    pair = await svc.verify_otp(phone=phone, code=otp.debug_code or "", full_name=full_name)
    user = await svc.get_user_by_id(pair.user.id)
    assert user is not None
    if roles:
        user.roles = [r.value for r in roles]
        user.two_factor_enabled = False
        await db_session.flush()
        # Re-issue token with updated roles
        pair2 = await svc.rotate_refresh_token(pair.refresh_token)
        if admin_unlocked:
            session = await svc.get_active_session(pair2.session_id)
            assert session is not None
            session.admin_verified_at = utcnow()
        await db_session.commit()
        return str(user.id), pair2.access_token
    await db_session.commit()
    return str(user.id), pair.access_token


def build_telegram_payload(
    tg_id: int = 777001,
    first_name: str = "Dilshod",
    username: str = "dilshod_de",
    auth_date: int | None = None,
    bot_token: str | None = None,
) -> dict:
    token = bot_token or get_settings().TELEGRAM_BOT_TOKEN
    payload = {
        "id": tg_id,
        "first_name": first_name,
        "username": username,
        "auth_date": auth_date if auth_date is not None else int(time.time()),
    }
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(payload.items()))
    secret_key = hashlib.sha256(token.encode("utf-8")).digest()
    payload["hash"] = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    return payload
