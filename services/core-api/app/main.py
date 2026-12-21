"""FastAPI application entrypoint for Sprachwerk Core API modular monolith."""

from __future__ import annotations

import asyncio
import contextlib
import time
from collections import Counter

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings
from app.core.database import get_engine, get_session_factory
from app.core.errors import register_exception_handlers
from app.core.idempotency import IdempotencyMiddleware
from app.core.logging import configure_logging, get_logger, set_trace_id
from app.core.rate_limit import RateLimitMiddleware
from app.core.storage import StorageService
from app.core.telemetry import attach_trace_id, init_telemetry, shutdown_telemetry
from app.modules.admin_cms.router import leads_router, router as admin_router
from app.modules.analytics_events.router import router as analytics_router
from app.modules.assessment.router import router as assessment_router
from app.modules.billing.router import router as billing_router
from app.modules.catalog.router import router as catalog_router
from app.modules.classroom.router import router as classroom_router
from app.modules.identity.router import router as identity_router
from app.modules.identity.telegram_poller import (
    should_start_telegram_poller,
    telegram_polling_loop,
)
from app.modules.identity.telegram_webhook import router as telegram_webhook_router
from app.modules.learning_plan.router import router as learning_plan_router
from app.modules.notifications.router import router as notifications_router
from app.modules.practice.router import attempts_router, router as practice_router

logger = get_logger("sprachwerk.main")
_metrics_counter: Counter[str] = Counter()


async def _check_needs_alembic_stamp() -> bool:
    from sqlalchemy import inspect as sa_inspect

    def _inspect(sync_conn) -> bool:
        inspector = sa_inspect(sync_conn)
        return inspector.has_table("identity_users") and not inspector.has_table("alembic_version")

    async with get_engine().connect() as conn:
        return await conn.run_sync(_inspect)


def _run_alembic_migrations(stamp_0001: bool = False) -> None:
    """Run Alembic migrations to head on startup (handles legacy unstamped volumes safely)."""
    from pathlib import Path

    from alembic import command
    from alembic.config import Config as AlembicConfig

    core_api_root = Path(__file__).resolve().parent.parent
    alembic_ini = core_api_root / "alembic.ini"
    alembic_cfg = AlembicConfig(str(alembic_ini))
    alembic_cfg.set_main_option("script_location", str(core_api_root / "alembic"))

    settings = get_settings()
    alembic_cfg.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

    if stamp_0001:
        command.stamp(alembic_cfg, "0001_initial_schema")

    command.upgrade(alembic_cfg, "head")


@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.APP_ENV != "test":
        try:
            needs_stamp = await _check_needs_alembic_stamp()
            await asyncio.to_thread(_run_alembic_migrations, needs_stamp)
        except Exception:
            configure_logging()
            logger.exception("Startup Alembic migration failed")
            raise
        finally:
            configure_logging()

        try:
            from app.seeds.exam_profiles import seed_exam_profiles

            session_factory = get_session_factory()
            async with session_factory() as session:
                await seed_exam_profiles(session)
                await session.commit()
        except Exception as exc:
            logger.warning("Startup auto-seed skipped", extra={"error": str(exc)})

        try:
            await asyncio.to_thread(StorageService().ensure_bucket_and_lifecycle)
        except Exception as exc:
            logger.warning("Startup S3 bucket/lifecycle check skipped", extra={"error": str(exc)})

    poller_task: asyncio.Task | None = None
    if should_start_telegram_poller():
        poller_task = asyncio.create_task(telegram_polling_loop())

    try:
        yield
    finally:
        shutdown_telemetry()
        if poller_task is not None:
            poller_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await poller_task


class TraceAndMetricsMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        incoming_trace = request.headers.get("X-Trace-Id")
        trace_id = set_trace_id(incoming_trace)
        attach_trace_id(trace_id)
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        response.headers["X-Trace-Id"] = trace_id
        response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
        _metrics_counter[f"http_requests_total{{method=\"{request.method}\",status=\"{response.status_code}\"}}"] += 1
        return response


def create_app() -> FastAPI:
    configure_logging()
    settings = get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description=(
            "Sprachwerk AI-powered German language exam preparation platform (Uzbekistan market). "
            "Strict Modular Monolith with data-driven Exam Profile Engine. "
            "Disclaimer: Taxminiy baho, rasmiy imtihon natijasi emas."
        ),
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url=f"{settings.API_V1_PREFIX}/docs",
        redoc_url=f"{settings.API_V1_PREFIX}/redoc",
        lifespan=lifespan,
    )

    # CORS configured for frontend (http://localhost:3000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Trace-Id", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
    )
    app.add_middleware(IdempotencyMiddleware, require_key=settings.REQUIRE_IDEMPOTENCY_KEY)
    app.add_middleware(RateLimitMiddleware, limit=settings.RATE_LIMIT_REQUESTS_PER_MINUTE)
    app.add_middleware(TraceAndMetricsMiddleware)

    register_exception_handlers(app)
    init_telemetry(
        app,
        service_name=settings.OTEL_SERVICE_NAME,
        endpoint=settings.OTEL_EXPORTER_OTLP_ENDPOINT,
        environment=settings.APP_ENV,
    )

    # Mount all 10 modular monolith routers under /v1
    prefix = settings.API_V1_PREFIX
    app.include_router(identity_router, prefix=prefix)
    app.include_router(telegram_webhook_router, prefix=prefix)
    app.include_router(catalog_router, prefix=prefix)
    app.include_router(practice_router, prefix=prefix)
    app.include_router(attempts_router, prefix=prefix)
    app.include_router(assessment_router, prefix=prefix)
    app.include_router(learning_plan_router, prefix=prefix)
    app.include_router(billing_router, prefix=prefix)
    app.include_router(classroom_router, prefix=prefix)
    app.include_router(notifications_router, prefix=prefix)
    app.include_router(admin_router, prefix=prefix)
    app.include_router(leads_router, prefix=prefix)
    app.include_router(analytics_router, prefix=prefix)

    @app.get("/health", tags=["Operations"])
    async def health_check():
        return {
            "status": "ok",
            "service": "core-api",
            "region": settings.DATA_RESIDENCY_REGION,
        }

    @app.get("/metrics", response_class=PlainTextResponse, tags=["Operations"])
    async def metrics():
        lines = [
            "# HELP http_requests_total Total HTTP requests processed by core-api",
            "# TYPE http_requests_total counter",
        ]
        for metric_key, count in sorted(_metrics_counter.items()):
            lines.append(f"{metric_key} {count}")
        return "\n".join(lines) + "\n"

    return app


app = create_app()
