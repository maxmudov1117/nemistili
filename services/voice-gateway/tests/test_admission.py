from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.admission import AdmissionController
from app.config import Settings
from app.main import create_app
from app.redis_store import RedisSessionStore


@pytest.mark.asyncio
async def test_admission_control_enforces_hard_cap_and_offers_text_fallback() -> None:
    store = RedisSessionStore("memory://")
    await store.connect()
    admission = AdmissionController(store, max_concurrent_sessions=2, avg_session_duration_seconds=360)

    d1 = await admission.try_acquire("s-1")
    d2 = await admission.try_acquire("s-2")
    assert d1.admitted is True and d1.active_sessions == 1
    assert d2.admitted is True and d2.active_sessions == 2

    # 3rd session exceeds cap -> queued with ~2 daqiqa wait & text fallback
    d3 = await admission.try_acquire("s-3")
    assert d3.admitted is False
    assert d3.status == "queued"
    assert d3.estimated_wait_text == "~2 daqiqa"
    assert d3.text_fallback_available is True

    status = await admission.get_status()
    assert status.accepting_voice is False
    assert status.active_sessions == 2
    assert status.queued_count == 1
    assert status.text_fallback_available is True

    # Release 1 slot -> s-3 can now be admitted
    await admission.release("s-1")
    d3_retry = await admission.try_acquire("s-3")
    assert d3_retry.admitted is True
    assert d3_retry.active_sessions == 2


def test_websocket_returns_admission_queued_when_at_capacity() -> None:
    cfg = Settings(
        redis_url="memory://",
        core_api_url="",
        voice_max_concurrent_sessions=1,
        ai_primary_provider="mock",
        ai_fallback_provider="mock",
    )
    app = create_app(settings=cfg)

    with TestClient(app) as client:
        with client.websocket_connect("/ws/v1/voice") as ws1:
            ws1.send_json(
                {
                    "version": "v1",
                    "type": "session.start",
                    "token": "tok-session-1",
                    "task_type_id": "goethe_b1_sprechen_teil1",
                    "mode": "exam_simulation",
                    "level": "B1",
                }
            )
            ready = ws1.receive_json()
            assert ready["type"] == "session.ready"
            _state = ws1.receive_json()

            # Second concurrent WS hits capacity limit = 1
            with client.websocket_connect("/ws/v1/voice") as ws2:
                ws2.send_json(
                    {
                        "version": "v1",
                        "type": "session.start",
                        "token": "tok-session-2",
                        "task_type_id": "goethe_b1_sprechen_teil1",
                        "mode": "exam_simulation",
                        "level": "B1",
                    }
                )
                err = ws2.receive_json()
                assert err["type"] == "error"
                assert err["code"] == "admission_queued"
                assert err["recoverable"] is True
                assert err["details"]["status"] == "queued"
                assert err["details"]["text_fallback_available"] is True
                assert "daqiqa" in err["details"]["estimated_wait_text"]

            # Status endpoint reflects full utilization
            resp = client.get("/v1/admission/status")
            assert resp.status_code == 200
            body = resp.json()
            assert body["active_sessions"] == 1
            assert body["accepting_voice"] is False
            assert body["text_fallback_available"] is True
