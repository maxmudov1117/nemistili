"""JWT token creation/verification, refresh token hashing, and cryptographic utilities."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt

from app.core.config import get_settings
from app.core.errors import AppError


def create_access_token(
    subject: str,
    roles: list[str],
    session_id: str,
    extra_claims: dict[str, Any] | None = None,
) -> tuple[str, int]:
    """Create a short-lived JWT access token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    exp = now + expires_delta
    payload: dict[str, Any] = {
        "sub": subject,
        "roles": roles,
        "sid": session_id,
        "type": "access",
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    if extra_claims:
        payload.update(extra_claims)
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, int(expires_delta.total_seconds())


def create_voice_session_token(
    subject: str,
    attempt_id: str,
    task_id: str,
) -> tuple[str, str, int]:
    """Create a one-time short-lived Voice Gateway session token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_delta = timedelta(seconds=settings.VOICE_TOKEN_EXPIRE_SECONDS)
    exp = now + expires_delta
    jti = uuid.uuid4().hex
    payload = {
        "sub": subject,
        "attempt_id": attempt_id,
        "task_id": task_id,
        "type": "voice_gateway",
        "one_time": True,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, jti, int(expires_delta.total_seconds())


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    """Decode and validate a JWT token."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError as exc:
        raise AppError(code="TOKEN_EXPIRED", message="Authentication token has expired.", status_code=401) from exc
    except jwt.InvalidTokenError as exc:
        raise AppError(code="INVALID_TOKEN", message="Invalid authentication token.", status_code=401) from exc

    if payload.get("type") != expected_type:
        raise AppError(code="INVALID_TOKEN_TYPE", message="Unexpected token type.", status_code=401)
    return payload


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_secret(value: str) -> str:
    """Deterministic SHA-256 hash for refresh tokens / OTP codes."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def constant_time_compare(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))
