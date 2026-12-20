"""Idempotency-Key middleware for mutating HTTP endpoints (TZ Section 7)."""

from __future__ import annotations

import hashlib
import time
from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.logging import get_trace_id

MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


class InMemoryIdempotencyStore:
    """TTL-based idempotency response cache (swappable with Redis in production)."""

    def __init__(self, ttl_seconds: int = 86400) -> None:
        self.ttl_seconds = ttl_seconds
        self._store: dict[str, tuple[float, int, bytes, dict[str, str], str]] = {}

    def get(self, key: str) -> tuple[int, bytes, dict[str, str], str] | None:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, status_code, body, headers, req_hash = entry
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        return status_code, body, headers, req_hash

    def set(
        self,
        key: str,
        status_code: int,
        body: bytes,
        headers: dict[str, str],
        req_hash: str,
    ) -> None:
        self._store[key] = (
            time.monotonic() + self.ttl_seconds,
            status_code,
            body,
            headers,
            req_hash,
        )

    def clear(self) -> None:
        self._store.clear()


idempotency_store = InMemoryIdempotencyStore()


class IdempotencyMiddleware(BaseHTTPMiddleware):
    """Caches responses for mutating requests bearing an `Idempotency-Key` header.

    If the same key is reused with a different request payload, returns 409 Conflict.
    If `require_key=True`, rejects mutating API requests without `Idempotency-Key` (400).
    """

    def __init__(self, app, require_key: bool = False) -> None:
        super().__init__(app)
        self.require_key = require_key

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if request.method not in MUTATING_METHODS:
            return await call_next(request)

        # Skip health/metrics/webhooks (webhooks have their own provider-level idempotency)
        path = request.url.path
        if not path.startswith("/v1/") or "/webhooks/" in path:
            return await call_next(request)

        idem_key = request.headers.get("Idempotency-Key")
        if not idem_key:
            exempt_from_required = (
                path == "/v1/auth/telegram/init"
                or path.startswith("/v1/practice/")
            )
            if self.require_key and not exempt_from_required:
                return JSONResponse(
                    status_code=400,
                    content={
                        "code": "IDEMPOTENCY_KEY_REQUIRED",
                        "message": "Idempotency-Key header is required for mutating requests.",
                        "trace_id": get_trace_id(),
                    },
                )
            return await call_next(request)

        body_bytes = await request.body()
        auth_header = request.headers.get("Authorization", "")
        auth_digest = hashlib.sha256(auth_header.encode("utf-8")).hexdigest()[:16] if auth_header else "anon"
        req_hash = hashlib.sha256(
            f"{request.method}:{path}:{auth_digest}:".encode("utf-8") + body_bytes
        ).hexdigest()
        cache_key = f"{request.method}:{path}:{auth_digest}:{idem_key}"

        cached = idempotency_store.get(cache_key)
        if cached is not None:
            status_code, cached_body, cached_headers, cached_req_hash = cached
            if cached_req_hash != req_hash:
                return JSONResponse(
                    status_code=409,
                    content={
                        "code": "IDEMPOTENCY_KEY_CONFLICT",
                        "message": "Idempotency-Key was already used with a different request payload.",
                        "trace_id": get_trace_id(),
                    },
                )
            replay_headers = dict(cached_headers)
            replay_headers["X-Idempotency-Replayed"] = "true"
            return Response(
                content=cached_body,
                status_code=status_code,
                headers=replay_headers,
                media_type=replay_headers.get("content-type", "application/json"),
            )

        response = await call_next(request)
        resp_body = b""
        async for chunk in response.body_iterator:
            resp_body += chunk

        saved_headers = {
            k: v
            for k, v in response.headers.items()
            if k.lower() not in {"content-length", "transfer-encoding"}
        }
        if response.status_code < 500:
            idempotency_store.set(cache_key, response.status_code, resp_body, saved_headers, req_hash)

        return Response(
            content=resp_body,
            status_code=response.status_code,
            headers=saved_headers,
            media_type=response.media_type,
        )
