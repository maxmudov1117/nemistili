from __future__ import annotations

import base64
import time

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def _b64_audio(payload: bytes) -> str:
    return base64.b64encode(payload).decode("ascii")


def test_full_websocket_voice_lifecycle_and_telemetry(test_settings: Settings) -> None:
    app = create_app(settings=test_settings)

    with TestClient(app) as client:
        # Health & Readiness
        assert client.get("/health").json()["status"] == "ok"
        ready_resp = client.get("/ready").json()
        assert ready_resp["status"] == "ready"

        with client.websocket_connect("/ws/v1/voice") as ws:
            ws.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "one-time-token-001",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                    "audio_codec": "opus",
                }
            )
            ready = ws.receive_json()
            assert ready["type"] == "session.ready"
            assert ready["state"] == "intro"
            assert ready["resumed"] is False
            session_id = ready["session_id"]

            state_msg = ws.receive_json()
            assert state_msg["type"] == "session.state"
            assert state_msg["phase"] == "intro"

            # Chunk 1: active speech -> emits transcript.partial
            ws.send_json(
                {
                    "version": "v1",
                    "type": "audio.chunk",
                    "data": _b64_audio(b"\x11\x22\x33\x44" * 16),
                    "sequence": 0,
                    "codec": "opus",
                    "duration_ms": 40,
                    "is_speech": True,
                    "end_of_turn": False,
                    "transcript_hint": "Guten Tag, ich bin bereit für die Prüfung.",
                }
            )
            partial = ws.receive_json()
            assert partial["type"] == "transcript.partial"
            assert partial["session_id"] == session_id

            # Chunk 2: end_of_turn -> transcript.final, session.state, agent.text, agent.audio, latency.metrics
            ws.send_json(
                {
                    "version": "v1",
                    "type": "audio.chunk",
                    "data": _b64_audio(b"\x00" * 32),
                    "sequence": 1,
                    "codec": "opus",
                    "duration_ms": 40,
                    "is_speech": False,
                    "end_of_turn": True,
                }
            )

            received_types: list[str] = []
            latency_msg = None
            while True:
                msg = ws.receive_json()
                received_types.append(msg["type"])
                if msg["type"] == "latency.metrics":
                    latency_msg = msg
                    break

            assert "transcript.final" in received_types
            assert "session.state" in received_types
            assert "agent.text" in received_types
            assert "agent.audio" in received_types
            assert latency_msg is not None
            assert latency_msg["slo_target_ms"] == 2500
            assert latency_msg["slo_violated"] is False
            assert latency_msg["turn_latency_ms"] >= 0.0

            # Text fallback turn (e.g., mobile user switches to text)
            ws.send_json(
                {
                    "version": "v1",
                    "type": "text.input",
                    "text": "Ich bin fertig und möchte jetzt beginnen.",
                    "sequence": 2,
                }
            )
            text_turn_types: list[str] = []
            while True:
                msg = ws.receive_json()
                text_turn_types.append(msg["type"])
                if msg["type"] == "latency.metrics":
                    break
            assert "transcript.final" in text_turn_types
            assert "agent.text" in text_turn_types

            # Clean session end + assessment handoff metadata
            ws.send_json(
                {
                    "version": "v1",
                    "type": "session.end",
                    "reason": "completed_by_user",
                }
            )
            ended = ws.receive_json()
            assert ended["type"] == "session.ended"
            assert ended["session_id"] == session_id
            assert ended["total_turns"] == 2
            assert ended["transcript_uri"].startswith("s3://")
            assert ended["audio_uri"].startswith("s3://")
            assert ended["assessment_job_id"].startswith("assess-")

        # Prometheus metrics reflect completed session and zero active sessions (no leaks)
        metrics_text = client.get("/metrics").text
        assert "voice_gateway_active_sessions 0" in metrics_text
        assert "voice_gateway_sessions_started_total 1" in metrics_text
        assert "voice_gateway_turn_latency_ms_count 2" in metrics_text


def test_disconnect_and_resume_within_30s_window(test_settings: Settings) -> None:
    app = create_app(settings=test_settings)

    with TestClient(app) as client:
        # Start session, advance one turn, then drop WS without session.end
        with client.websocket_connect("/ws/v1/voice") as ws:
            ws.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "one-time-token-resume",
                    "task_type_id": "goethe_b1_sprechen_teil2",
                    "mode": "practice",
                    "level": "B1",
                }
            )
            ready = ws.receive_json()
            session_id = ready["session_id"]
            resume_token = ready["resume_token"]
            _state = ws.receive_json()

            ws.send_json(
                {
                    "version": "v1",
                    "type": "text.input",
                    "text": "Hallo, ich bin bereit!",
                }
            )
            while ws.receive_json()["type"] != "latency.metrics":
                pass
            # Abrupt disconnect (context exits without session.end)

        # Reconnect within 30s window using resume_token
        with client.websocket_connect("/ws/v1/voice") as ws_resumed:
            ws_resumed.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "resume_token": resume_token,
                    "task_type_id": "goethe_b1_sprechen_teil2",
                    "mode": "practice",
                    "level": "B1",
                }
            )
            ready2 = ws_resumed.receive_json()
            assert ready2["type"] == "session.ready"
            assert ready2["resumed"] is True
            assert ready2["session_id"] == session_id
            assert ready2["state"] == "prep"  # Preserved phase across disconnect!

            state2 = ws_resumed.receive_json()
            assert state2["type"] == "session.state"
            assert state2["phase"] == "prep"

            ws_resumed.send_json({"version": "v1", "type": "session.end", "reason": "user_ended"})
            ended = ws_resumed.receive_json()
            assert ended["type"] == "session.ended"
            assert ended["total_turns"] == 1

        metrics_text = client.get("/metrics").text
        assert "voice_gateway_disconnects_total 1" in metrics_text
        assert "voice_gateway_sessions_resumed_total 1" in metrics_text


def test_expired_resume_token_and_replayed_one_time_token_rejected() -> None:
    cfg = Settings(
        redis_url="memory://",
        core_api_url="",
        voice_resume_window_seconds=5,
        ai_primary_provider="mock",
        ai_fallback_provider="mock",
    )
    app = create_app(settings=cfg)

    with TestClient(app) as client:
        # 1. Unknown/expired resume_token is rejected
        with client.websocket_connect("/ws/v1/voice") as ws:
            ws.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "resume_token": "expired-or-unknown-token",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                }
            )
            err = ws.receive_json()
            assert err["type"] == "error"
            assert err["code"] == "resume_token_expired"
            assert err["recoverable"] is False

        # 2. One-time token cannot be replayed
        with client.websocket_connect("/ws/v1/voice") as ws1:
            ws1.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "single-use-token-xyz",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                }
            )
            assert ws1.receive_json()["type"] == "session.ready"
            _ = ws1.receive_json()
            ws1.send_json({"version": "v1", "type": "session.end"})
            assert ws1.receive_json()["type"] == "session.ended"

        with client.websocket_connect("/ws/v1/voice") as ws2:
            ws2.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "single-use-token-xyz",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                }
            )
            err = ws2.receive_json()
            assert err["type"] == "error"
            assert err["code"] == "invalid_session_token"
            assert err["recoverable"] is False
