from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import secrets
import time
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.protocol import AudioCodec, CEFRLevel, ExamMode

logger = logging.getLogger(__name__)


class TranscriptEntry(BaseModel):
    turn_id: str
    speaker: Literal["learner", "examiner"]
    text: str
    phase: str
    timestamp: float = Field(default_factory=time.time)
    duration_ms: int = 0
    confidence: float = 1.0


class AudioChunkRef(BaseModel):
    sequence: int
    codec: AudioCodec
    byte_length: int
    duration_ms: int
    timestamp: float
    storage_key: str


class SessionRecord(BaseModel):
    session_id: str
    user_id: str
    task_type_id: str
    mode: ExamMode
    level: CEFRLevel
    audio_codec: AudioCodec = AudioCodec.OPUS
    resume_token: str = Field(default_factory=lambda: secrets.token_urlsafe(24))
    status: Literal["active", "disconnected", "saved_continue_later", "completed"] = "active"
    state_machine: dict[str, Any]
    turns: list[dict[str, Any]] = Field(default_factory=list)
    transcript: list[TranscriptEntry] = Field(default_factory=list)
    audio_chunks: list[AudioChunkRef] = Field(default_factory=list)
    latency_history: list[dict[str, Any]] = Field(default_factory=list)
    provider_events: list[dict[str, Any]] = Field(default_factory=list)
    created_at: float = Field(default_factory=time.time)
    updated_at: float = Field(default_factory=time.time)
    disconnected_at: float | None = None
    transcript_uri: str | None = None
    audio_uri: str | None = None
    assessment_job_id: str | None = None


class _MemoryBackend:
    """Async-safe TTL key-value backend used when Redis is unavailable or in tests."""

    def __init__(self) -> None:
        self._data: dict[str, tuple[str, float | None]] = {}
        self._sets: dict[str, set[str]] = {}
        self._lock = asyncio.Lock()

    def _is_expired(self, expires_at: float | None) -> bool:
        return expires_at is not None and time.monotonic() >= expires_at

    async def set(self, key: str, value: str, ex: int | None = None) -> None:
        async with self._lock:
            expires_at = (time.monotonic() + ex) if ex is not None else None
            self._data[key] = (value, expires_at)

    async def setnx(self, key: str, value: str, ex: int | None = None) -> bool:
        async with self._lock:
            existing = self._data.get(key)
            if existing is not None and not self._is_expired(existing[1]):
                return False
            expires_at = (time.monotonic() + ex) if ex is not None else None
            self._data[key] = (value, expires_at)
            return True

    async def get(self, key: str) -> str | None:
        async with self._lock:
            item = self._data.get(key)
            if item is None:
                return None
            value, expires_at = item
            if self._is_expired(expires_at):
                self._data.pop(key, None)
                return None
            return value

    async def delete(self, key: str) -> None:
        async with self._lock:
            self._data.pop(key, None)

    async def sadd(self, key: str, member: str) -> int:
        async with self._lock:
            s = self._sets.setdefault(key, set())
            before = len(s)
            s.add(member)
            return 1 if len(s) > before else 0

    async def srem(self, key: str, member: str) -> int:
        async with self._lock:
            s = self._sets.get(key)
            if not s or member not in s:
                return 0
            s.discard(member)
            return 1

    async def scard(self, key: str) -> int:
        async with self._lock:
            return len(self._sets.get(key, set()))

    async def sismember(self, key: str, member: str) -> bool:
        async with self._lock:
            return member in self._sets.get(key, set())

    async def ping(self) -> bool:
        return True

    async def aclose(self) -> None:
        return None


class RedisSessionStore:
    """Stateless session state store backed by Redis with automatic in-memory fallback."""

    SESSION_PREFIX = "vg:session:"
    RESUME_PREFIX = "vg:resume:"
    USED_TOKEN_PREFIX = "vg:used_token:"

    def __init__(
        self,
        redis_url: str,
        *,
        resume_window_seconds: int = 30,
        secret_key: str = "dev-secret-change-in-production",
        require_signed_token: bool = False,
        session_ttl_seconds: int = 7200,
        saved_continue_ttl_seconds: int = 86400 * 7,
    ) -> None:
        self.redis_url = redis_url
        self.resume_window_seconds = resume_window_seconds
        self.secret_key = secret_key
        self.require_signed_token = require_signed_token
        self.session_ttl_seconds = session_ttl_seconds
        self.saved_continue_ttl_seconds = saved_continue_ttl_seconds
        self._redis: Any = None
        self._memory = _MemoryBackend()
        self.using_memory_fallback: bool = True

    async def connect(self) -> None:
        if not self.redis_url or self.redis_url.startswith("memory://"):
            self.using_memory_fallback = True
            return
        try:
            import redis.asyncio as aioredis

            client = aioredis.from_url(
                self.redis_url,
                encoding="utf-8",
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
            )
            await client.ping()
            self._redis = client
            self.using_memory_fallback = False
            logger.info("Connected to Redis session store at %s", self.redis_url)
        except Exception as exc:
            logger.warning(
                "Redis unavailable (%s); falling back to in-memory session store",
                exc,
            )
            self._redis = None
            self.using_memory_fallback = True

    async def close(self) -> None:
        if self._redis is not None:
            try:
                await self._redis.aclose()
            except Exception:
                pass
            self._redis = None

    @property
    def backend(self) -> Any:
        return self._redis if (self._redis is not None and not self.using_memory_fallback) else self._memory

    async def is_healthy(self) -> bool:
        try:
            return bool(await self.backend.ping())
        except Exception:
            return False

    async def save_session(self, record: SessionRecord, ttl_seconds: int | None = None) -> None:
        record.updated_at = time.time()
        ttl = ttl_seconds if ttl_seconds is not None else self.session_ttl_seconds
        key = f"{self.SESSION_PREFIX}{record.session_id}"
        await self.backend.set(key, record.model_dump_json(), ex=ttl)

    async def get_session(self, session_id: str) -> SessionRecord | None:
        key = f"{self.SESSION_PREFIX}{session_id}"
        raw = await self.backend.get(key)
        if not raw:
            return None
        return SessionRecord.model_validate_json(raw)

    async def bind_resume_token(
        self,
        resume_token: str,
        session_id: str,
        ttl_seconds: int | None = None,
    ) -> None:
        ttl = ttl_seconds if ttl_seconds is not None else self.resume_window_seconds
        await self.backend.set(f"{self.RESUME_PREFIX}{resume_token}", session_id, ex=ttl)

    async def resolve_resume_token(self, resume_token: str) -> SessionRecord | None:
        """Resolve a resume_token within the 30-second reconnect window."""
        session_id = await self.backend.get(f"{self.RESUME_PREFIX}{resume_token}")
        if not session_id:
            return None
        record = await self.get_session(session_id)
        if record is None or record.status == "completed":
            return None
        return record

    async def clear_resume_token(self, resume_token: str) -> None:
        await self.backend.delete(f"{self.RESUME_PREFIX}{resume_token}")

    async def mark_disconnected(self, record: SessionRecord) -> None:
        record.status = "disconnected"
        record.disconnected_at = time.time()
        await self.save_session(record)
        await self.bind_resume_token(
            record.resume_token,
            record.session_id,
            ttl_seconds=self.resume_window_seconds,
        )

    async def mark_saved_continue_later(self, record: SessionRecord) -> None:
        """Persist session state durably when all AI providers fail so learner work is never lost."""
        record.status = "saved_continue_later"
        await self.save_session(record, ttl_seconds=self.saved_continue_ttl_seconds)
        await self.bind_resume_token(
            record.resume_token,
            record.session_id,
            ttl_seconds=self.saved_continue_ttl_seconds,
        )

    def create_signed_session_token(self, user_id: str, nonce: str | None = None) -> str:
        """Helper to mint HMAC-SHA256 one-time session tokens (compatible with Core API)."""
        n = nonce or secrets.token_hex(8)
        payload = f"{user_id}:{n}"
        sig = hmac.new(self.secret_key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
        return f"{payload}:{sig}"

    async def validate_one_time_token(self, token: str) -> tuple[bool, str | None]:
        """Validate a one-time session auth token and prevent replay."""
        if not token or len(token) < 6:
            return False, None

        token_digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
        used_key = f"{self.USED_TOKEN_PREFIX}{token_digest}"
        first_use = await self.backend.setnx(used_key, "1", ex=3600)
        if not first_use:
            return False, None

        parts = token.split(":")
        if len(parts) == 3:
            user_id, nonce, provided_sig = parts
            expected_sig = hmac.new(
                self.secret_key.encode("utf-8"),
                f"{user_id}:{nonce}".encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()[:24]
            if hmac.compare_digest(provided_sig, expected_sig):
                return True, user_id
            if self.require_signed_token:
                return False, None

        if self.require_signed_token:
            return False, None

        return True, None
