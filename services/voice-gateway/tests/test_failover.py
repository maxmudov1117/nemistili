from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest

from app.config import Settings
from app.failover import (
    AllProvidersFailedError,
    FailoverManager,
    LLMProvider,
    MockGermanExaminerLLM,
    MockStreamingSTTProvider,
    MockStreamingTTSProvider,
    ProviderError,
)
from app.pipeline import VoicePipeline
from app.protocol import CEFRLevel, ExamMode, ExaminerPhase
from app.redis_store import RedisSessionStore, SessionRecord
from app.state_machine import ExaminerStateMachine
from app.telemetry import metrics


class FailingLLMProvider(LLMProvider):
    def __init__(self, name: str = "failing-primary-llm") -> None:
        self.name = name

    async def stream_response(
        self,
        *,
        system_prompt: str,
        user_text: str,
        history: list[dict[str, str]],
        phase: ExaminerPhase,
        mode: ExamMode,
        hint: str | None = None,
    ) -> AsyncIterator[str]:
        raise ProviderError("Simulated upstream 503 outage")
        yield ""  # pragma: no cover


@pytest.mark.asyncio
async def test_automatic_failover_from_primary_to_backup_llm() -> None:
    mgr = FailoverManager(
        stt_providers=[MockStreamingSTTProvider("primary-stt")],
        llm_providers=[FailingLLMProvider("gemini"), MockGermanExaminerLLM("backup-llm")],
        tts_providers=[MockStreamingTTSProvider("primary-tts")],
    )

    provider_name, chunks = await mgr.stream_llm(
        system_prompt="Du bist Prüfer.",
        user_text="Guten Tag, ich bin bereit.",
        history=[],
        phase=ExaminerPhase.PREP,
        mode=ExamMode.EXAM_SIMULATION,
    )
    assert provider_name == "backup-llm"
    assert len("".join(chunks).strip()) > 10
    assert metrics.provider_failovers_total[("llm", "gemini", "backup-llm")] == 1


@pytest.mark.asyncio
async def test_all_providers_failed_persists_session_continue_later(test_settings: Settings) -> None:
    store = RedisSessionStore("memory://")
    await store.connect()

    mgr = FailoverManager(
        stt_providers=[MockStreamingSTTProvider("primary-stt")],
        llm_providers=[FailingLLMProvider("primary-llm"), FailingLLMProvider("backup-llm")],
        tts_providers=[MockStreamingTTSProvider("primary-tts")],
    )

    sm = ExaminerStateMachine(
        task_type_id="goethe_b1_sprechen_teil1",
        mode=ExamMode.EXAM_SIMULATION,
        level=CEFRLevel.B1,
    )
    record = SessionRecord(
        session_id="vs-outage-test",
        user_id="learner-42",
        task_type_id="goethe_b1_sprechen_teil1",
        mode=ExamMode.EXAM_SIMULATION,
        level=CEFRLevel.B1,
        state_machine=sm.to_dict(),
    )
    await store.save_session(record)

    emitted: list[dict[str, Any]] = []

    async def capture(msg: dict[str, Any]) -> None:
        emitted.append(msg)

    async with httpx.AsyncClient() as http_client:
        pipeline = VoicePipeline(
            settings=test_settings,
            store=store,
            failover=mgr,
            http_client=http_client,
        )
        await pipeline.process_text_turn(
            record=record,
            state_machine=sm,
            text="Ich bin bereit.",
            request_hint=False,
            retry_phase=False,
            trace_id="trace-outage-1",
            send=capture,
        )

    errors = [m for m in emitted if m["type"] == "error"]
    assert len(errors) == 1
    assert errors[0]["code"] == "session_saved_continue_later"
    assert errors[0]["recoverable"] is True
    assert errors[0]["details"]["session_id"] == "vs-outage-test"
    assert errors[0]["details"]["resume_token"] == record.resume_token

    saved = await store.get_session("vs-outage-test")
    assert saved is not None
    assert saved.status == "saved_continue_later"

    # Also verify direct AllProvidersFailedError raises when called directly
    with pytest.raises(AllProvidersFailedError):
        await mgr.stream_llm(
            system_prompt="Test",
            user_text="Test",
            history=[],
            phase=ExaminerPhase.INTRO,
            mode=ExamMode.EXAM_SIMULATION,
        )


@pytest.mark.asyncio
async def test_deepgram_verbatim_stt_and_azure_tts_with_failover() -> None:
    from app.failover import AzureNeuralTTSProvider, DeepgramVerbatimSTTProvider

    captured_requests: list[tuple[str, dict[str, Any]]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(
            (str(request.url), {"headers": dict(request.headers)})
        )
        if "api.deepgram.com" in str(request.url):
            # Simulate failed first call if trigger header/query or return transcript
            return httpx.Response(
                200,
                json={
                    "results": {
                        "channels": [
                            {
                                "alternatives": [
                                    {
                                        "transcript": "Ich habe nach Berlin gefahren",
                                        "confidence": 0.94,
                                    }
                                ]
                            }
                        ]
                    }
                },
            )
        if "tts.speech.microsoft.com" in str(request.url):
            return httpx.Response(200, content=b"OggS-azure-opus-bytes")
        return httpx.Response(500)

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as mock_client:
        settings = Settings(
            deepgram_api_key="dg-test-key",
            azure_speech_key="az-test-key",
            azure_speech_region="germanywestcentral",
            azure_tts_voice="de-DE-KatjaNeural",
        )
        mgr = FailoverManager.from_settings(settings, mock_client)
        assert isinstance(mgr.stt_providers[0], DeepgramVerbatimSTTProvider)
        assert isinstance(mgr.tts_providers[0], AzureNeuralTTSProvider)

        stt_res = await mgr.transcribe_final(b"fake-audio-bytes")
        assert stt_res.provider == "deepgram-nova2-de"
        assert stt_res.text == "Ich habe nach Berlin gefahren"
        assert "smart_format=false" in captured_requests[0][0]
        assert "language=de" in captured_requests[0][0]

        tts_provider, b64_frames = await mgr.synthesize_sentence_b64("Hallo, wie geht es Ihnen?")
        assert tts_provider == "azure-neural-tts"
        assert len(b64_frames) >= 1
        assert "germanywestcentral.tts.speech.microsoft.com" in captured_requests[1][0]

    # Verify failover to mock if Azure returns 503
    def failing_azure(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="Azure down")

    async with httpx.AsyncClient(transport=httpx.MockTransport(failing_azure)) as fail_client:
        mgr_fail = FailoverManager(
            stt_providers=[
                DeepgramVerbatimSTTProvider("dg-test-key", client=fail_client),
                MockStreamingSTTProvider("mock-stt-backup"),
            ],
            llm_providers=[MockGermanExaminerLLM("mock-llm")],
            tts_providers=[
                AzureNeuralTTSProvider("az-test-key", client=fail_client),
                MockStreamingTTSProvider("mock-tts-backup"),
            ],
        )
        fb_stt = await mgr_fail.transcribe_final(b"audio", hint="Guten Tag")
        assert fb_stt.provider == "mock-stt-backup"
        fb_tts_name, _ = await mgr_fail.synthesize_sentence_b64("Test")
        assert fb_tts_name == "mock-tts-backup"
