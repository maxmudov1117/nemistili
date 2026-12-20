"""Sliding-window rate-limiting middleware emitting standard X-RateLimit-* headers (TZ Section 7)."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.logging import get_trace_id


class RateLimiter:
    def __init__(self, limit: int = 120, window_seconds: int = 60) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, client_key: str) -> tuple[bool, int, int]:
        now = time.time()
        window_start = now - self.window_seconds
        bucket = self._hits[client_key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()

        if len(bucket) >= self.limit:
            reset_at = int(bucket[0] + self.window_seconds)
            return False, 0, reset_at

        bucket.append(now)
        remaining = max(0, self.limit - len(bucket))
        reset_at = int(now + self.window_seconds)
        return True, remaining, reset_at

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = RateLimiter()


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, limit: int = 120, window_seconds: int = 60) -> None:
        super().__init__(app)
        rate_limiter.limit = limit
        rate_limiter.window_seconds = window_seconds

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if request.url.path in {"/health", "/metrics"}:
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        allowed, remaining, reset_at = rate_limiter.check(client_ip)
        headers = {
            "X-RateLimit-Limit": str(rate_limiter.limit),
            "X-RateLimit-Remaining": str(remaining),
            "X-RateLimit-Reset": str(reset_at),
        }
        if not allowed:
            return JSONResponse(
                status_code=429,
                headers=headers,
                content={
                    "code": "RATE_LIMITED",
                    "message": "Too many requests. Please retry later.",
                    "trace_id": get_trace_id(),
                },
            )

        response = await call_next(request)
        for k, v in headers.items():
            response.headers[k] = v
        return response
