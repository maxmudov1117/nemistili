"""FastAPI authentication, RBAC, 2FA, and parental consent dependencies."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Callable

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import decode_token
from app.modules.identity.admin_password import is_admin_unlocked
from app.modules.identity.models import (
    ADMIN_2FA_REQUIRED_ROLES,
    ADMIN_PASSWORD_ROLES,
    DeviceSession,
    User,
    UserRole,
)
from app.modules.identity.service import IdentityService

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    user: User
    session: DeviceSession
    roles: set[str]


async def get_auth_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> AuthContext:
    if credentials is None or not credentials.credentials:
        raise AppError(code="UNAUTHORIZED", message="Missing authorization bearer token.", status_code=401)

    payload = decode_token(credentials.credentials, expected_type="access")
    user_id = uuid.UUID(payload["sub"])
    session_id = uuid.UUID(payload["sid"])

    identity_svc = IdentityService(db)
    session = await identity_svc.get_active_session(session_id)
    if not session or session.user_id != user_id:
        raise AppError(code="SESSION_REVOKED", message="Session is no longer active.", status_code=401)

    user = await identity_svc.get_user_by_id(user_id)
    if not user or not user.is_active:
        raise AppError(code="UNAUTHORIZED", message="User account is inactive.", status_code=401)

    return AuthContext(user=user, session=session, roles=set(user.roles))


async def get_current_user(auth: AuthContext = Depends(get_auth_context)) -> User:
    return auth.user


def require_parental_consent_cleared(user: User = Depends(get_current_user)) -> User:
    """Blocks minors (<16) from protected learning/voice actions until parent grants consent."""
    if user.requires_parental_consent and not user.parental_consent_granted:
        raise AppError(
            code="PARENTAL_CONSENT_REQUIRED",
            message="Users under 16 require verified parental consent before continuing.",
            status_code=403,
        )
    return user


def _require_admin_password(auth: AuthContext) -> None:
    if not is_admin_unlocked(auth.session):
        raise AppError(
            code="ADMIN_PASSWORD_REQUIRED",
            message="Enter the admin panel password to continue.",
            status_code=403,
        )


async def get_admin_role_context(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
    """An admin who may not have entered the panel password yet."""
    if not auth.roles & ADMIN_PASSWORD_ROLES:
        raise AppError(
            code="FORBIDDEN",
            message="You do not have permission to perform this action.",
            status_code=403,
        )
    return auth


def can_read_learner_results(auth: AuthContext) -> bool:
    """Whether the caller may open other learners' results (ADR-003).

    Support and raters must have 2FA enabled and passed. Super admins follow the same
    2FA rule as the admin panel, and admin roles also need the panel password.
    Raises 403 when the role fits but one of these is missing.
    """
    is_super_admin = UserRole.SUPER_ADMIN.value in auth.roles
    if not is_super_admin and not auth.roles & {UserRole.SUPPORT.value, UserRole.RATER.value}:
        return False
    enabled, verified = auth.user.two_factor_enabled, auth.session.two_factor_verified
    if (enabled and verified) or (is_super_admin and not enabled):
        if auth.roles & ADMIN_PASSWORD_ROLES:
            _require_admin_password(auth)
        return True
    raise AppError(
        code="TWO_FA_REQUIRED",
        message="Two-factor authentication verification is required to view learner results.",
        status_code=403,
    )


def require_roles(*allowed_roles: UserRole, enforce_2fa: bool = True) -> Callable:
    """RBAC guard supporting all 9 platform roles and 2FA enforcement for admin/support."""
    allowed_values = {r.value for r in allowed_roles}

    async def _guard(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not (auth.roles & allowed_values) and UserRole.SUPER_ADMIN.value not in auth.roles:
            raise AppError(
                code="FORBIDDEN",
                message="You do not have permission to perform this action.",
                status_code=403,
            )
        if enforce_2fa and (auth.roles & ADMIN_2FA_REQUIRED_ROLES):
            if auth.user.two_factor_enabled and not auth.session.two_factor_verified:
                raise AppError(
                    code="TWO_FA_REQUIRED",
                    message="Two-factor authentication verification is required for this role.",
                    status_code=403,
                )
        if auth.roles & ADMIN_PASSWORD_ROLES:
            _require_admin_password(auth)
        return auth

    return _guard
