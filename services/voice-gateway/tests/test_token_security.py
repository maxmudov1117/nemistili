"""One-time token handling against the real Redis client API, and production safety."""

from __future__ import annotations

from unittest.mock import create_autospec

import pytest
from pydantic import ValidationError
from redis.asyncio import Redis

from app.config import Settings
from app.redis_store import RedisSessionStore


def _redis_store(**kwargs) -> tuple[RedisSessionStore, dict]:
    """Store on an autospecced Redis client: a call the real client rejects raises TypeError."""
    data: dict[str, str] = {}
    client = create_autospec(Redis, instance=True)

    async def fake_set(name, value, ex=None, nx=False, **_):
        if nx and name in data:
            return None
        data[name] = value
        data[f"{name}:ex"] = ex
        return True

    client.set.side_effect = fake_set
    store = RedisSessionStore("redis://unused", **kwargs)
    store._redis = client
    store.using_memory_fallback = False
    return store, data


@pytest.mark.asyncio
async def test_token_is_single_use_with_real_redis_signature():
    store, data = _redis_store(secret_key="k", require_signed_token=True)
    token = store.create_signed_session_token("user-1")
    assert await store.validate_one_time_token(token) == (True, "user-1")
    assert await store.validate_one_time_token(token) == (False, None)
    assert 3600 in data.values()


@pytest.mark.asyncio
async def test_token_is_single_use_with_memory_backend():
    store = RedisSessionStore("memory://", secret_key="k", require_signed_token=True)
    token = store.create_signed_session_token("user-1")
    assert await store.validate_one_time_token(token) == (True, "user-1")
    assert await store.validate_one_time_token(token) == (False, None)


def test_production_always_requires_signed_tokens(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("APP_ENV", "production")
    cfg = Settings(_env_file=None, secret_key="s" * 40, require_signed_session_token=False)
    assert cfg.environment == "production"
    assert cfg.require_signed_session_token is True


def test_production_refuses_default_secret(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("SECRET_KEY", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)
