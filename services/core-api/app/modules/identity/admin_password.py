"""Separate password for the admin panel (ADR-004).

Reset a forgotten password on the server:
    python -m app.modules.identity.admin_password reset admin@example.com
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import secrets
import sys
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.identity.models import DeviceSession, User

UNLOCK_DURATION = timedelta(hours=8)
MIN_LENGTH = 12
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_DURATION = timedelta(minutes=15)

_SCRYPT = {"n": 2**15, "r": 8, "p": 3, "maxmem": 64 * 1024 * 1024, "dklen": 32}


def _hash(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, **_SCRYPT)
    return "$".join(("scrypt", base64.b64encode(salt).decode(), base64.b64encode(digest).decode()))


def _matches(password: str, stored: str) -> bool:
    _, salt, digest = stored.split("$")
    actual = hashlib.scrypt(password.encode("utf-8"), salt=base64.b64decode(salt), **_SCRYPT)
    return hmac.compare_digest(actual, base64.b64decode(digest))


def _utc(value: datetime | None) -> datetime | None:
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


def is_admin_unlocked(session: DeviceSession) -> bool:
    verified_at = _utc(session.admin_verified_at)
    return verified_at is not None and utcnow() < verified_at + UNLOCK_DURATION


async def _audit(db: AsyncSession, user_id: uuid.UUID, event: str) -> None:
    from app.modules.admin_cms.service import AdminCMSService

    await AdminCMSService(db).record_audit(
        actor_user_id=user_id, action=f"admin_password.{event}", target_type="user", target_id=str(user_id)
    )


class AdminPasswordService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    @staticmethod
    def locked_until(user: User) -> datetime | None:
        until = _utc(user.admin_password_locked_until)
        return until if until is not None and until > utcnow() else None

    async def _lock_user(self, user: User) -> None:
        """Serialize attempts for one admin, so parallel guesses are all counted."""
        await self.db.execute(
            select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True)
        )

    async def _lock_sessions(self, user_id: uuid.UUID) -> None:
        await self.db.execute(
            update(DeviceSession)
            .where(DeviceSession.user_id == user_id, DeviceSession.admin_verified_at.is_not(None))
            .values(admin_verified_at=None)
        )

    def _raise_locked(self) -> None:
        raise AppError(
            code="ADMIN_PASSWORD_LOCKED",
            message="Too many wrong passwords. Admin access is locked for 15 minutes.",
            status_code=429,
        )

    async def _check(self, user: User, password: str) -> None:
        """Check the password of an already locked user row and count failures."""
        if self.locked_until(user):
            self._raise_locked()
        if user.admin_password_hash and await asyncio.to_thread(_matches, password, user.admin_password_hash):
            user.admin_password_attempts = 0
            user.admin_password_locked_until = None
            return

        user.admin_password_attempts = int(user.admin_password_attempts or 0) + 1
        locked = user.admin_password_attempts >= MAX_FAILED_ATTEMPTS
        if locked:
            user.admin_password_attempts = 0
            user.admin_password_locked_until = utcnow() + LOCKOUT_DURATION
            await self._lock_sessions(user.id)
        await _audit(self.db, user.id, "locked" if locked else "failed")
        # The raised error rolls the request back, so the counter must be committed first.
        await self.db.commit()
        if locked:
            self._raise_locked()
        # 403 rather than 401: the web client refreshes and repeats a request after 401.
        raise AppError(code="ADMIN_PASSWORD_INVALID", message="Wrong admin password.", status_code=403)

    async def verify(self, user: User, session: DeviceSession, password: str) -> None:
        await self._lock_user(user)
        if not user.admin_password_hash:
            raise AppError(
                code="ADMIN_PASSWORD_NOT_SET", message="Admin password is not set yet.", status_code=409
            )
        await self._check(user, password)
        session.admin_verified_at = utcnow()
        await _audit(self.db, user.id, "unlocked")

    async def set_password(
        self, user: User, session: DeviceSession, new_password: str, current_password: str | None
    ) -> None:
        if len(new_password) < MIN_LENGTH:
            raise AppError(
                code="ADMIN_PASSWORD_TOO_SHORT",
                message=f"The admin password must have at least {MIN_LENGTH} characters.",
                status_code=422,
            )
        await self._lock_user(user)
        changing = bool(user.admin_password_hash)
        if changing:
            await self._check(user, current_password or "")
        user.admin_password_hash = await asyncio.to_thread(_hash, new_password)
        user.admin_password_attempts = 0
        user.admin_password_locked_until = None
        await self._lock_sessions(user.id)
        await self.db.refresh(session)
        session.admin_verified_at = utcnow()
        await _audit(self.db, user.id, "changed" if changing else "set")


async def reset_admin_password(db: AsyncSession, email: str) -> bool:
    """Forget the password of one admin; they choose a new one on the next visit."""
    user = (
        await db.execute(
            select(User).where(func.lower(User.email) == email.strip().lower(), User.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if user is None:
        return False
    user.admin_password_hash = None
    user.admin_password_attempts = 0
    user.admin_password_locked_until = None
    await AdminPasswordService(db)._lock_sessions(user.id)
    await _audit(db, user.id, "reset")
    await db.flush()
    return True


async def _main(argv: list[str]) -> int:
    from app.core.database import get_engine, get_session_factory

    if len(argv) != 2 or argv[0] != "reset":
        print("Usage: python -m app.modules.identity.admin_password reset <email>")
        return 2
    try:
        async with get_session_factory()() as db:
            found = await reset_admin_password(db, argv[1])
            await db.commit()
    finally:
        await get_engine().dispose()
    print("Admin password reset. Open the admin panel to set a new one." if found else "User not found.")
    return 0 if found else 1


if __name__ == "__main__":
    # Several modules must be imported for SQLAlchemy to resolve relationships.
    import app.main  # noqa: F401

    raise SystemExit(asyncio.run(_main(sys.argv[1:])))
