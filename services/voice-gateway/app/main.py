from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import PlainTextResponse
from pydantic import ValidationError

from app.admission import AdmissionController, AdmissionStatus
from app.config import Settings, get_settings
from app.failover import FailoverManager
from app.pipeline import VADEndpointDetector, VoicePipeline
from app.protocol import (
    AudioChunkMessage,
    ErrorMessage,
    SessionEndMessage,
    SessionReadyMessage,
    SessionStartMessage,
    SessionStateMessage,
    TextInputMessage,
    parse_client_message,
)
from app.redis_store import RedisSessionStore, SessionRecord
from app.state_machine import ExaminerStateMachine
from app.telemetry import init_otel_exporter, metrics, shutdown_otel_exporter

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    store: RedisSessionStore | None = None,
    failover: FailoverManager | None = None,
) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        session_store = store or RedisSessionStore(
            cfg.redis_url,
            resume_window_seconds=cfg.voice_resume_window_seconds,
            secret_key=cfg.secret_key,
            require_signed_token=cfg.require_signed_session_token,
        )
        await session_store.connect()

        http_client = httpx.AsyncClient(
            limits=httpx.Limits(max_keepalive_connections=64, max_connections=256),
            timeout=cfg.provider_timeout_seconds,
        )
        admission = AdmissionController(
            session_store,
            max_concurrent_sessions=cfg.voice_max_concurrent_sessions,
            avg_session_duration_seconds=cfg.voice_avg_session_duration_seconds,
        )
        failover_mgr = failover or FailoverManager.from_settings(cfg, http_client)
        pipeline = VoicePipeline(
            settings=cfg,
            store=session_store,
            failover=failover_mgr,
            http_client=http_client,
        )

        application.state.settings = cfg
        application.state.store = session_store
        application.state.admission = admission
        application.state.failover = failover_mgr
        application.state.pipeline = pipeline
        application.state.http_client = http_client

        init_otel_exporter(
            service_name=cfg.otel_service_name,
            endpoint=cfg.otel_exporter_otlp_endpoint,
            environment=cfg.environment,
        )

        try:
            yield
        finally:
            shutdown_otel_exporter()
            await http_client.aclose()
            await session_store.close()

    application = FastAPI(
        title="Sprachwerk Voice Gateway",
        version="1.0.0",
        lifespan=lifespan,
    )

    @application.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": cfg.service_name}

    @application.get("/ready")
    async def ready() -> dict[str, Any]:
        store_ok = await application.state.store.is_healthy()
        status = await application.state.admission.get_status()
        return {
            "status": "ready" if store_ok else "degraded",
            "store_healthy": store_ok,
            "store_mode": "memory_fallback" if application.state.store.using_memory_fallback else "redis",
            "active_sessions": status.active_sessions,
            "max_concurrent_sessions": status.max_concurrent_sessions,
        }

    @application.get("/metrics", response_class=PlainTextResponse)
    async def prometheus_metrics() -> PlainTextResponse:
        return PlainTextResponse(
            content=metrics.render_prometheus(),
            media_type="text/plain; version=0.0.4; charset=utf-8",
        )

    @application.get("/v1/admission/status", response_model=AdmissionStatus)
    async def admission_status() -> AdmissionStatus:
        return await application.state.admission.get_status()

    @application.websocket("/ws/v1/voice")
    async def voice_websocket(websocket: WebSocket) -> None:
        await websocket.accept()

        store_inst: RedisSessionStore = application.state.store
        admission_inst: AdmissionController = application.state.admission
        pipeline_inst: VoicePipeline = application.state.pipeline
        app_cfg: Settings = application.state.settings

        record: SessionRecord | None = None
        state_machine: ExaminerStateMachine | None = None
        admitted_session_id: str | None = None
        ended_cleanly = False

        async def send_json(payload: dict[str, Any]) -> None:
            await websocket.send_json(payload)

        try:
            # Step 1: Receive and validate session.start
            raw_start = await websocket.receive_json()
            try:
                first_msg = parse_client_message(raw_start)
            except ValidationError as exc:
                await send_json(
                    ErrorMessage(
                        code="invalid_protocol_message",
                        message="First message must be a valid v1 session.start payload.",
                        recoverable=False,
                        details={"errors": exc.errors()},
                    ).model_dump(mode="json")
                )
                await websocket.close(code=4000)
                return

            if not isinstance(first_msg, SessionStartMessage):
                await send_json(
                    ErrorMessage(
                        trace_id=first_msg.trace_id,
                        code="session_start_required",
                        message="Expected 'session.start' as the first message.",
                        recoverable=False,
                    ).model_dump(mode="json")
                )
                await websocket.close(code=4000)
                return

            resumed = False
            if first_msg.resume_token:
                existing = await store_inst.resolve_resume_token(first_msg.resume_token)
                if existing is None:
                    await send_json(
                        ErrorMessage(
                            trace_id=first_msg.trace_id,
                            code="resume_token_expired",
                            message="Resume token is invalid or outside the 30-second reconnect window.",
                            recoverable=False,
                        ).model_dump(mode="json")
                    )
                    await websocket.close(code=4004)
                    return
                record = existing
                record.status = "active"
                record.disconnected_at = None
                state_machine = ExaminerStateMachine.from_dict(record.state_machine)
                resumed = True
            else:
                valid, token_user_id = await store_inst.validate_one_time_token(first_msg.token or "")
                if not valid:
                    await send_json(
                        ErrorMessage(
                            trace_id=first_msg.trace_id,
                            code="invalid_session_token",
                            message="One-time session token is invalid or already used.",
                            recoverable=False,
                        ).model_dump(mode="json")
                    )
                    await websocket.close(code=4001)
                    return

                session_id = f"vs-{uuid.uuid4().hex[:16]}"
                state_machine = ExaminerStateMachine(
                    task_type_id=first_msg.task_type_id,
                    mode=first_msg.mode,
                    level=first_msg.level,
                    barge_in_min_speech_ms=app_cfg.barge_in_min_speech_ms,
                    barge_in_cooldown_ms=app_cfg.barge_in_cooldown_ms,
                )
                record = SessionRecord(
                    session_id=session_id,
                    user_id=token_user_id or first_msg.user_id or "anonymous",
                    task_type_id=first_msg.task_type_id,
                    mode=first_msg.mode,
                    level=first_msg.level,
                    audio_codec=first_msg.audio_codec,
                    state_machine=state_machine.to_dict(),
                )

            # Step 2: Hard admission control check
            decision = await admission_inst.try_acquire(record.session_id)
            if not decision.admitted:
                await send_json(
                    ErrorMessage(
                        trace_id=first_msg.trace_id,
                        code="admission_queued",
                        message=(
                            f"Ovozli imtihon serveri band. Taxminiy kutish vaqti: "
                            f"{decision.estimated_wait_text}. Matnli rejimdan foydalanishingiz mumkin."
                        ),
                        recoverable=True,
                        details=decision.model_dump(mode="json"),
                    ).model_dump(mode="json")
                )
                await websocket.close(code=1013)
                return

            admitted_session_id = record.session_id
            await store_inst.save_session(record)
            await store_inst.bind_resume_token(
                record.resume_token,
                record.session_id,
                ttl_seconds=app_cfg.voice_resume_window_seconds,
            )
            metrics.inc_session_started(resumed=resumed)

            # Step 3: Emit session.ready and current session.state
            await send_json(
                SessionReadyMessage(
                    trace_id=first_msg.trace_id,
                    session_id=record.session_id,
                    resume_token=record.resume_token,
                    state=state_machine.phase,
                    resumed=resumed,
                    mode=state_machine.mode,
                    level=state_machine.level,
                    task_type_id=state_machine.task_type_id,
                    phase_remaining_seconds=state_machine.remaining_seconds(),
                    resume_window_seconds=app_cfg.voice_resume_window_seconds,
                    audio_codec=record.audio_codec,
                ).model_dump(mode="json")
            )

            await send_json(
                SessionStateMessage(
                    trace_id=first_msg.trace_id,
                    session_id=record.session_id,
                    phase=state_machine.phase,
                    previous_phase=None,
                    remaining_seconds=state_machine.remaining_seconds(),
                    mode=state_machine.mode,
                    barge_in_allowed=state_machine.barge_in.is_barge_in_allowed(
                        state_machine.phase, state_machine.mode
                    ),
                    prompt_summary=state_machine.prompt_summary(),
                ).model_dump(mode="json")
            )

            # Step 4: Streaming message loop
            vad = VADEndpointDetector(silence_endpoint_ms=app_cfg.vad_silence_endpoint_ms)
            while True:
                raw_msg = await websocket.receive_json()
                try:
                    msg = parse_client_message(raw_msg)
                except ValidationError as exc:
                    await send_json(
                        ErrorMessage(
                            code="invalid_message",
                            message="Malformed v1 WebSocket message.",
                            recoverable=True,
                            details={"errors": exc.errors()},
                        ).model_dump(mode="json")
                    )
                    continue

                if isinstance(msg, AudioChunkMessage):
                    await pipeline_inst.process_audio_chunk(
                        record=record,
                        state_machine=state_machine,
                        vad=vad,
                        msg=msg,
                        send=send_json,
                    )
                elif isinstance(msg, TextInputMessage):
                    await pipeline_inst.process_text_turn(
                        record=record,
                        state_machine=state_machine,
                        text=msg.text,
                        request_hint=msg.request_hint,
                        retry_phase=msg.retry_phase,
                        trace_id=msg.trace_id,
                        send=send_json,
                    )
                elif isinstance(msg, SessionEndMessage):
                    ended_msg = await pipeline_inst.finalize_session(
                        record=record,
                        state_machine=state_machine,
                        reason=msg.reason,
                        trace_id=msg.trace_id,
                    )
                    await send_json(ended_msg.model_dump(mode="json"))
                    ended_cleanly = True
                    await websocket.close(code=1000)
                    return
                else:
                    await send_json(
                        ErrorMessage(
                            trace_id=msg.trace_id,
                            code="session_already_started",
                            message="Session is already active.",
                            recoverable=True,
                        ).model_dump(mode="json")
                    )

        except WebSocketDisconnect:
            if record is not None and not ended_cleanly:
                metrics.inc_disconnect()
                if state_machine is not None:
                    record.state_machine = state_machine.to_dict()
                await store_inst.mark_disconnected(record)
        except Exception as exc:
            logger.exception("Unhandled error in voice WebSocket handler: %s", exc)
            if record is not None and not ended_cleanly:
                if state_machine is not None:
                    record.state_machine = state_machine.to_dict()
                await store_inst.mark_disconnected(record)
            try:
                await send_json(
                    ErrorMessage(
                        code="internal_gateway_error",
                        message="Unexpected voice gateway error. Session saved for reconnect.",
                        recoverable=True,
                    ).model_dump(mode="json")
                )
            except Exception:
                pass
        finally:
            if admitted_session_id is not None:
                await admission_inst.release(admitted_session_id)

    return application


app = create_app()
