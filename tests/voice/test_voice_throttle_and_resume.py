"""Automated Voice & Network Reliability Test Suite (TZ Sections 4.2, 8.1, 8.4, 13).

Validates Sprachwerk Voice Gateway (`ws://localhost:8001/ws/v1/voice`) under:
  1. Scripted German learner audio playback under simulated 4G and 3G throttling.
  2. Turn latency SLO verification: p95 turn_latency_ms <= 2500ms.
  3. Mid-session abrupt disconnect and reconnect within the 30-second window via `resume_token`.
  4. Admission control capacity enforcement with queue/text-fallback guidance (`admission_queued`).

Usage:
  # Against live Voice Gateway (Docker Compose / staging):
  pytest tests/voice/test_voice_throttle_and_resume.py -v
  python tests/voice/test_voice_throttle_and_resume.py

  # Offline in-process verification against services/voice-gateway (no Docker required):
  VOICE_INPROCESS=1 pytest tests/voice/test_voice_throttle_and_resume.py -v
"""

from __future__ import annotations

import asyncio
import base64
import json
import math
import os
import random
import sys
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
VOICE_GATEWAY_DIR = REPO_ROOT / "services" / "voice-gateway"
AI_GATEWAY_DIR = REPO_ROOT / "services" / "ai-gateway"

VOICE_WS_URL = os.environ.get("VOICE_WS_URL", "ws://localhost:8001/ws/v1/voice")
VOICE_INPROCESS = os.environ.get("VOICE_INPROCESS", "0") == "1"
TURN_LATENCY_P95_SLO_MS = 2500.0

SCRIPTED_GERMAN_TURNS: list[str] = [
    "Guten Tag, ich heiße Sardor und ich lerne seit einem Jahr Deutsch, weil ich in München studieren möchte.",
    "Wir könnten uns am Samstag um 16 Uhr im Stadtzentrum treffen und zusammen ein Geschenk für Lukas kaufen.",
    "Ich habe gestern nach die Schule gegangen, aber mein Freund war leider krank.",
    "Einerseits finde ich digitale Lernplattformen sehr praktisch, andererseits braucht man auch persönliche Gespräche.",
]


@dataclass(frozen=True)
class NetworkProfile:
    name: str
    min_delay_ms: float
    max_delay_ms: float
    jitter_spike_prob: float
    jitter_spike_ms: float


PROFILE_4G = NetworkProfile(
    name="UZ_4G",
    min_delay_ms=35.0,
    max_delay_ms=75.0,
    jitter_spike_prob=0.05,
    jitter_spike_ms=110.0,
)

PROFILE_3G = NetworkProfile(
    name="UZ_3G",
    min_delay_ms=140.0,
    max_delay_ms=260.0,
    jitter_spike_prob=0.15,
    jitter_spike_ms=380.0,
)


def _synthesize_pcm16_chunks(text: str, num_chunks: int = 4) -> list[str]:
    """Generate deterministic base64-encoded PCM16-like audio frames for scripted learner speech."""
    raw = f"MOCK_AUDIO:{text}".encode("utf-8")
    # Pad to ensure multiple realistic non-empty frames
    if len(raw) < num_chunks * 32:
        raw = raw.ljust(num_chunks * 32, b"\x00")
    step = math.ceil(len(raw) / num_chunks)
    return [base64.b64encode(raw[i : i + step]).decode("ascii") for i in range(0, len(raw), step)]


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = max(0, min(len(ordered) - 1, math.ceil((pct / 100.0) * len(ordered)) - 1))
    return ordered[idx]


async def _simulate_network_delay(profile: NetworkProfile, rng: random.Random) -> None:
    delay_ms = rng.uniform(profile.min_delay_ms, profile.max_delay_ms)
    if rng.random() < profile.jitter_spike_prob:
        delay_ms += profile.jitter_spike_ms
    await asyncio.sleep(delay_ms / 1000.0)


# ---------------------------------------------------------------------------
# Live WebSocket Runner (ws://localhost:8001/ws/v1/voice)
# ---------------------------------------------------------------------------


async def _recv_until_turn_complete(ws: Any, timeout_sec: float = 10.0) -> dict[str, Any]:
    """Collect server messages for a single learner turn until latency.metrics arrives."""
    collected: dict[str, Any] = {
        "transcript_final": None,
        "agent_texts": [],
        "agent_audio_chunks": 0,
        "latency_metrics": None,
        "states": [],
        "errors": [],
    }
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        remaining = max(0.1, deadline - time.monotonic())
        raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
        msg = json.loads(raw)
        mtype = msg.get("type")
        if mtype == "transcript.final":
            collected["transcript_final"] = msg
        elif mtype == "agent.text":
            collected["agent_texts"].append(msg)
        elif mtype == "agent.audio":
            collected["agent_audio_chunks"] += 1
        elif mtype == "session.state":
            collected["states"].append(msg)
        elif mtype == "latency.metrics":
            collected["latency_metrics"] = msg
            break
        elif mtype == "error":
            collected["errors"].append(msg)
            if not msg.get("recoverable", True):
                break
    return collected


async def run_live_throttle_and_resume(
    ws_url: str = VOICE_WS_URL,
    profile: NetworkProfile = PROFILE_3G,
) -> dict[str, Any]:
    """Execute scripted German audio streaming, mid-session disconnect, and 30s reconnect."""
    import websockets

    rng = random.Random(42)
    turn_latencies_ms: list[float] = []
    wall_latencies_ms: list[float] = []

    # --- Phase 1: Connect and stream 2 scripted German turns under throttled profile ---
    async with websockets.connect(ws_url, open_timeout=10, close_timeout=5) as ws:
        start_payload = {
            "version": "v1",
            "type": "session.start",
            "token": f"qa-token-{uuid.uuid4().hex[:12]}",
            "task_type_id": "goethe_b1_sprechen_teil1",
            "mode": "exam_simulation",
            "level": "B1",
            "audio_codec": "pcm16",
            "sample_rate": 16000,
            "user_id": "qa-learner-01",
        }
        await ws.send(json.dumps(start_payload))

        ready = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
        assert ready["type"] == "session.ready", f"Expected session.ready, got {ready}"
        assert ready["resumed"] is False
        assert ready["resume_window_seconds"] >= 30
        session_id = ready["session_id"]
        resume_token = ready["resume_token"]

        initial_state = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
        assert initial_state["type"] == "session.state"

        seq = 0
        for turn_text in SCRIPTED_GERMAN_TURNS[:2]:
            chunks = _synthesize_pcm16_chunks(turn_text, num_chunks=3)
            for idx, b64_frame in enumerate(chunks):
                await _simulate_network_delay(profile, rng)
                is_last = idx == len(chunks) - 1
                chunk_msg = {
                    "version": "v1",
                    "type": "audio.chunk",
                    "data": b64_frame,
                    "sequence": seq,
                    "codec": "pcm16",
                    "sample_rate": 16000,
                    "duration_ms": 40,
                    "is_speech": True,
                    "end_of_turn": is_last,
                    "transcript_hint": turn_text if is_last else None,
                }
                seq += 1
                if is_last:
                    turn_t0 = time.perf_counter()
                await ws.send(json.dumps(chunk_msg))

            result = await _recv_until_turn_complete(ws)
            wall_ms = round((time.perf_counter() - turn_t0) * 1000.0, 2)
            assert result["latency_metrics"] is not None, f"Missing latency.metrics: {result}"
            assert result["transcript_final"] is not None
            assert len(result["agent_texts"]) >= 1
            assert result["agent_audio_chunks"] >= 1
            turn_latencies_ms.append(float(result["latency_metrics"]["turn_latency_ms"]))
            wall_latencies_ms.append(wall_ms)

        # Simulate abrupt mid-session mobile drop (no session.end sent)

    # Brief mobile tunnel outage (well inside 30-second resume window)
    await asyncio.sleep(0.5)

    # --- Phase 2: Reconnect with resume_token and finish remaining turns ---
    async with websockets.connect(ws_url, open_timeout=10, close_timeout=5) as ws2:
        resume_payload = {
            "version": "v1",
            "type": "session.start",
            "resume_token": resume_token,
            "task_type_id": "goethe_b1_sprechen_teil1",
            "mode": "exam_simulation",
            "level": "B1",
            "audio_codec": "pcm16",
            "sample_rate": 16000,
        }
        await ws2.send(json.dumps(resume_payload))

        resumed_ready = json.loads(await asyncio.wait_for(ws2.recv(), timeout=5.0))
        assert resumed_ready["type"] == "session.ready", f"Resume failed: {resumed_ready}"
        assert resumed_ready["resumed"] is True
        assert resumed_ready["session_id"] == session_id

        resumed_state = json.loads(await asyncio.wait_for(ws2.recv(), timeout=5.0))
        assert resumed_state["type"] == "session.state"

        for turn_text in SCRIPTED_GERMAN_TURNS[2:]:
            chunks = _synthesize_pcm16_chunks(turn_text, num_chunks=2)
            for idx, b64_frame in enumerate(chunks):
                await _simulate_network_delay(PROFILE_4G, rng)
                is_last = idx == len(chunks) - 1
                if is_last:
                    turn_t0 = time.perf_counter()
                await ws2.send(
                    json.dumps(
                        {
                            "version": "v1",
                            "type": "audio.chunk",
                            "data": b64_frame,
                            "sequence": seq,
                            "codec": "pcm16",
                            "sample_rate": 16000,
                            "duration_ms": 40,
                            "is_speech": True,
                            "end_of_turn": is_last,
                            "transcript_hint": turn_text if is_last else None,
                        }
                    )
                )
                seq += 1

            result = await _recv_until_turn_complete(ws2)
            wall_ms = round((time.perf_counter() - turn_t0) * 1000.0, 2)
            assert result["latency_metrics"] is not None
            turn_latencies_ms.append(float(result["latency_metrics"]["turn_latency_ms"]))
            wall_latencies_ms.append(wall_ms)

        # Clean session.end
        await ws2.send(json.dumps({"version": "v1", "type": "session.end", "reason": "qa_completed"}))
        ended = json.loads(await asyncio.wait_for(ws2.recv(), timeout=5.0))
        assert ended["type"] == "session.ended"
        assert ended["total_turns"] >= len(SCRIPTED_GERMAN_TURNS)

    p95_server_ms = _percentile(turn_latencies_ms, 95)
    p95_wall_ms = _percentile(wall_latencies_ms, 95)
    assert p95_server_ms <= TURN_LATENCY_P95_SLO_MS, (
        f"Server turn latency p95 {p95_server_ms}ms exceeded SLO {TURN_LATENCY_P95_SLO_MS}ms"
    )
    return {
        "session_id": session_id,
        "resumed": True,
        "turns": len(turn_latencies_ms),
        "p95_server_ms": p95_server_ms,
        "p95_wall_ms": p95_wall_ms,
    }


# ---------------------------------------------------------------------------
# In-Process Verification (uses services/voice-gateway directly for CI)
# ---------------------------------------------------------------------------


def _build_inprocess_app(max_concurrent_sessions: int = 10):
    for p in (str(VOICE_GATEWAY_DIR), str(AI_GATEWAY_DIR)):
        if p not in sys.path:
            sys.path.insert(0, p)

    from app.config import Settings
    from app.main import create_app

    cfg = Settings(
        redis_url="memory://",
        core_api_url="",
        ai_primary_provider="mock",
        ai_fallback_provider="mock",
        stt_provider="mock",
        tts_provider="mock",
        gemini_api_key="",
        require_signed_session_token=False,
        voice_max_concurrent_sessions=max_concurrent_sessions,
        voice_resume_window_seconds=30,
        voice_turn_latency_slo_ms=2500,
    )
    return create_app(settings=cfg)


def _receive_turn_sync(ws: Any) -> dict[str, Any]:
    out: dict[str, Any] = {
        "transcript_final": None,
        "agent_texts": [],
        "agent_audio_chunks": 0,
        "latency_metrics": None,
    }
    for _ in range(30):
        msg = ws.receive_json()
        mtype = msg.get("type")
        if mtype == "transcript.final":
            out["transcript_final"] = msg
        elif mtype == "agent.text":
            out["agent_texts"].append(msg)
        elif mtype == "agent.audio":
            out["agent_audio_chunks"] += 1
        elif mtype == "latency.metrics":
            out["latency_metrics"] = msg
            break
    return out


def run_inprocess_throttle_and_resume() -> dict[str, Any]:
    from starlette.testclient import TestClient

    app = _build_inprocess_app(max_concurrent_sessions=10)
    latencies: list[float] = []

    with TestClient(app) as client:
        # 1. Start session & stream 2 German turns
        with client.websocket_connect("/ws/v1/voice") as ws:
            ws.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "qa-inproc-token-01",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                    "audio_codec": "pcm16",
                    "sample_rate": 16000,
                }
            )
            ready = ws.receive_json()
            assert ready["type"] == "session.ready"
            assert ready["resumed"] is False
            session_id = ready["session_id"]
            resume_token = ready["resume_token"]
            _ = ws.receive_json()  # session.state

            seq = 0
            for text in SCRIPTED_GERMAN_TURNS[:2]:
                chunks = _synthesize_pcm16_chunks(text, num_chunks=3)
                for idx, frame in enumerate(chunks):
                    time.sleep(0.05)  # Simulated mobile chunk spacing
                    is_last = idx == len(chunks) - 1
                    ws.send_json(
                        {
                            "version": "v1",
                            "type": "audio.chunk",
                            "data": frame,
                            "sequence": seq,
                            "codec": "pcm16",
                            "sample_rate": 16000,
                            "duration_ms": 40,
                            "is_speech": True,
                            "end_of_turn": is_last,
                            "transcript_hint": text if is_last else None,
                        }
                    )
                    seq += 1
                res = _receive_turn_sync(ws)
                assert res["latency_metrics"] is not None
                latencies.append(float(res["latency_metrics"]["turn_latency_ms"]))
            # Abrupt disconnect on context exit (no session.end)

        # 2. Reconnect with resume_token within 30s window
        with client.websocket_connect("/ws/v1/voice") as ws2:
            ws2.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "resume_token": resume_token,
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                    "audio_codec": "pcm16",
                    "sample_rate": 16000,
                }
            )
            resumed = ws2.receive_json()
            assert resumed["type"] == "session.ready"
            assert resumed["resumed"] is True
            assert resumed["session_id"] == session_id
            _ = ws2.receive_json()  # session.state

            for text in SCRIPTED_GERMAN_TURNS[2:]:
                chunks = _synthesize_pcm16_chunks(text, num_chunks=2)
                for idx, frame in enumerate(chunks):
                    is_last = idx == len(chunks) - 1
                    ws2.send_json(
                        {
                            "version": "v1",
                            "type": "audio.chunk",
                            "data": frame,
                            "sequence": seq,
                            "codec": "pcm16",
                            "sample_rate": 16000,
                            "duration_ms": 40,
                            "is_speech": True,
                            "end_of_turn": is_last,
                            "transcript_hint": text if is_last else None,
                        }
                    )
                    seq += 1
                res = _receive_turn_sync(ws2)
                assert res["latency_metrics"] is not None
                latencies.append(float(res["latency_metrics"]["turn_latency_ms"]))

            ws2.send_json({"version": "v1", "type": "session.end", "reason": "qa_completed"})
            ended = ws2.receive_json()
            assert ended["type"] == "session.ended"
            assert ended["total_turns"] == len(SCRIPTED_GERMAN_TURNS)

    p95 = _percentile(latencies, 95)
    assert p95 <= TURN_LATENCY_P95_SLO_MS
    return {"session_id": session_id, "resumed": True, "turns": len(latencies), "p95_server_ms": p95}


def run_inprocess_admission_control_fallback() -> dict[str, Any]:
    """Verify hard admission control queues excess sessions with Uzbek text-fallback guidance."""
    from starlette.testclient import TestClient

    app = _build_inprocess_app(max_concurrent_sessions=1)
    with TestClient(app) as client:
        with client.websocket_connect("/ws/v1/voice") as ws1:
            ws1.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "qa-slot-1",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                }
            )
            ready = ws1.receive_json()
            assert ready["type"] == "session.ready"
            _ = ws1.receive_json()

            # Second concurrent session must be rejected with admission_queued & text fallback message
            with client.websocket_connect("/ws/v1/voice") as ws2:
                ws2.send_json(
                    {
                        "version": "v1",
                        "type": "session.start",
                        "token": "qa-slot-2",
                        "task_type_id": "goethe_b1_sprechen_teil1",
                        "mode": "exam_simulation",
                        "level": "B1",
                    }
                )
                err = ws2.receive_json()
                assert err["type"] == "error"
                assert err["code"] == "admission_queued"
                assert err["recoverable"] is True
                assert "Matnli rejim" in err["message"]
                assert err["details"]["admitted"] is False
                return err


# ---------------------------------------------------------------------------
# Pytest Entrypoints
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_voice_throttled_3g_4g_stream_and_30s_resume() -> None:
    if VOICE_INPROCESS:
        summary = run_inprocess_throttle_and_resume()
    else:
        summary = await run_live_throttle_and_resume(VOICE_WS_URL, PROFILE_3G)
    assert summary["resumed"] is True
    assert summary["p95_server_ms"] <= TURN_LATENCY_P95_SLO_MS


def test_voice_admission_control_text_fallback() -> None:
    err = run_inprocess_admission_control_fallback()
    assert err["code"] == "admission_queued"
    assert err["recoverable"] is True


if __name__ == "__main__":
    if VOICE_INPROCESS:
        res = run_inprocess_throttle_and_resume()
        adm = run_inprocess_admission_control_fallback()
        print(json.dumps({"throttle_and_resume": res, "admission_fallback": adm["code"]}, indent=2))
    else:
        res = asyncio.run(run_live_throttle_and_resume(VOICE_WS_URL, PROFILE_3G))
        print(json.dumps({"throttle_and_resume": res}, indent=2))
