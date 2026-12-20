"""Uniform API error schema ({code, message, trace_id}) and exception handlers (TZ Section 7)."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.logging import get_logger, get_trace_id

logger = get_logger("sprachwerk.errors")


class ErrorResponse(BaseModel):
    code: str
    message: str
    trace_id: str
    details: Any | None = None


class AppError(Exception):
    """Domain/application error mapped to uniform JSON error responses."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: Any | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        trace_id = get_trace_id()
        payload = ErrorResponse(
            code=exc.code,
            message=exc.message,
            trace_id=trace_id,
            details=exc.details,
        ).model_dump(exclude_none=True)
        return JSONResponse(status_code=exc.status_code, content=payload)

    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        trace_id = get_trace_id()
        code_map = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
        }
        code = code_map.get(exc.status_code, f"HTTP_{exc.status_code}")
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        payload = ErrorResponse(
            code=code,
            message=message,
            trace_id=trace_id,
        ).model_dump(exclude_none=True)
        return JSONResponse(status_code=exc.status_code, content=payload, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        trace_id = get_trace_id()
        payload = ErrorResponse(
            code="VALIDATION_ERROR",
            message="Request validation failed",
            trace_id=trace_id,
            details=exc.errors(),
        ).model_dump(exclude_none=True)
        return JSONResponse(status_code=422, content=payload)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        trace_id = get_trace_id()
        logger.exception("Unhandled exception occurred", extra={"error": str(exc)})
        payload = ErrorResponse(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected internal error occurred.",
            trace_id=trace_id,
        ).model_dump(exclude_none=True)
        return JSONResponse(status_code=500, content=payload)
