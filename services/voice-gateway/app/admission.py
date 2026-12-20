from __future__ import annotations

import math
from pydantic import BaseModel

from app.redis_store import RedisSessionStore
from app.telemetry import metrics


class AdmissionDecision(BaseModel):
    admitted: bool
    status: str  # "admitted" | "queued"
    active_sessions: int
    max_concurrent_sessions: int
    queue_position: int = 0
    estimated_wait_seconds: int = 0
    estimated_wait_text: str = ""
    text_fallback_available: bool = True


class AdmissionStatus(BaseModel):
    active_sessions: int
    max_concurrent_sessions: int
    utilization_percent: float
    queued_count: int
    accepting_voice: bool
    estimated_wait_seconds: int
    estimated_wait_text: str
    text_fallback_available: bool = True


class AdmissionController:
    """Hard admission control tied to AI provider concurrency quotas.

    Tracks active sessions in Redis (with automatic in-memory fallback) so
    horizontally scaled Voice Gateway pods enforce a single global cap.
    """

    ACTIVE_SET_KEY = "vg:admission:active_sessions"
    QUEUE_SET_KEY = "vg:admission:queued_sessions"

    def __init__(
        self,
        store: RedisSessionStore,
        *,
        max_concurrent_sessions: int = 300,
        avg_session_duration_seconds: int = 360,
    ) -> None:
        self.store = store
        self.max_concurrent_sessions = max_concurrent_sessions
        self.avg_session_duration_seconds = avg_session_duration_seconds

    def _estimate_wait(self, queue_position: int) -> tuple[int, str]:
        if queue_position <= 0:
            return 0, "0 soniya"
        # Approximate Little's Law drain rate: slots freed per second = capacity / avg_duration
        drain_rate_per_sec = max(0.01, self.max_concurrent_sessions / float(self.avg_session_duration_seconds))
        est_seconds = max(60, int(math.ceil(queue_position / drain_rate_per_sec)))
        est_minutes = max(2 if est_seconds >= 90 else 1, int(math.ceil(est_seconds / 60.0)))
        if queue_position == 1 and est_minutes < 2:
            est_minutes = 2
            est_seconds = 120
        return est_seconds, f"~{est_minutes} daqiqa"

    async def try_acquire(self, session_id: str) -> AdmissionDecision:
        backend = self.store.backend

        # Already admitted (e.g., reconnect / resume)
        if await backend.sismember(self.ACTIVE_SET_KEY, session_id):
            active = int(await backend.scard(self.ACTIVE_SET_KEY))
            metrics.set_active_sessions(active)
            return AdmissionDecision(
                admitted=True,
                status="admitted",
                active_sessions=active,
                max_concurrent_sessions=self.max_concurrent_sessions,
            )

        active = int(await backend.scard(self.ACTIVE_SET_KEY))
        if active >= self.max_concurrent_sessions:
            await backend.sadd(self.QUEUE_SET_KEY, session_id)
            queue_pos = max(1, int(await backend.scard(self.QUEUE_SET_KEY)))
            wait_seconds, wait_text = self._estimate_wait(queue_pos)
            metrics.inc_admission_rejection()
            return AdmissionDecision(
                admitted=False,
                status="queued",
                active_sessions=active,
                max_concurrent_sessions=self.max_concurrent_sessions,
                queue_position=queue_pos,
                estimated_wait_seconds=wait_seconds,
                estimated_wait_text=wait_text,
                text_fallback_available=True,
            )

        await backend.sadd(self.ACTIVE_SET_KEY, session_id)
        await backend.srem(self.QUEUE_SET_KEY, session_id)
        new_active = int(await backend.scard(self.ACTIVE_SET_KEY))

        # Race guard: if concurrent requests pushed us over the hard cap, roll back.
        if new_active > self.max_concurrent_sessions:
            await backend.srem(self.ACTIVE_SET_KEY, session_id)
            await backend.sadd(self.QUEUE_SET_KEY, session_id)
            queue_pos = max(1, int(await backend.scard(self.QUEUE_SET_KEY)))
            wait_seconds, wait_text = self._estimate_wait(queue_pos)
            metrics.inc_admission_rejection()
            return AdmissionDecision(
                admitted=False,
                status="queued",
                active_sessions=self.max_concurrent_sessions,
                max_concurrent_sessions=self.max_concurrent_sessions,
                queue_position=queue_pos,
                estimated_wait_seconds=wait_seconds,
                estimated_wait_text=wait_text,
                text_fallback_available=True,
            )

        metrics.set_active_sessions(new_active)
        return AdmissionDecision(
            admitted=True,
            status="admitted",
            active_sessions=new_active,
            max_concurrent_sessions=self.max_concurrent_sessions,
        )

    async def release(self, session_id: str) -> None:
        backend = self.store.backend
        await backend.srem(self.ACTIVE_SET_KEY, session_id)
        await backend.srem(self.QUEUE_SET_KEY, session_id)
        active = int(await backend.scard(self.ACTIVE_SET_KEY))
        metrics.set_active_sessions(active)

    async def get_status(self) -> AdmissionStatus:
        backend = self.store.backend
        active = int(await backend.scard(self.ACTIVE_SET_KEY))
        queued = int(await backend.scard(self.QUEUE_SET_KEY))
        accepting = active < self.max_concurrent_sessions
        utilization = round((active / float(self.max_concurrent_sessions)) * 100.0, 2)
        wait_seconds, wait_text = (0, "0 soniya") if accepting else self._estimate_wait(max(1, queued + 1))
        return AdmissionStatus(
            active_sessions=active,
            max_concurrent_sessions=self.max_concurrent_sessions,
            utilization_percent=utilization,
            queued_count=queued,
            accepting_voice=accepting,
            estimated_wait_seconds=wait_seconds,
            estimated_wait_text=wait_text,
            text_fallback_available=True,
        )
