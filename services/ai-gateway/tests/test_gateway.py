"""Tests for provider-agnostic AIGateway: failover, circuit breaker, budget guard, PII stripping."""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any

import pytest

from ai_gateway.config import get_settings
from ai_gateway.gateway import AIGateway, BudgetExceededError, CircuitBreaker, PIIGuard
from ai_gateway.providers.base import LLMProvider, ProviderError
from ai_gateway.providers.mock import MockLLMProvider
from ai_gateway.schemas import LLMMessage, LLMResponse


class FlakyLLMProvider(LLMProvider):
    """Test helper provider that fails N times or always fails with a structured ProviderError."""

    name = "gemini"

    def __init__(self, *, fail_times: int = 10, retryable: bool = True) -> None:
        self.fail_times = fail_times
        self.retryable = retryable
        self.calls = 0
        self.last_messages: list[LLMMessage] = []

    async def generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        json_mode: bool = False,
        response_schema: dict[str, Any] | None = None,
        cache_key: str | None = None,
    ) -> LLMResponse:
        self.calls += 1
        self.last_messages = messages
        if self.calls <= self.fail_times:
            raise ProviderError(
                "Simulated upstream 503",
                provider=self.name,
                error_code="HTTP_503",
                retryable=self.retryable,
                status_code=503,
            )
        return LLMResponse(
            text="Erfolgreiche Antwort nach Retry.",
            provider=self.name,
            model=model or "gemini-2.0-flash",
            input_tokens=50,
            output_tokens=20,
            cost_usd=0.05,
        )

    async def stream_generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        cache_key: str | None = None,
    ) -> AsyncIterator[str]:
        self.calls += 1
        raise ProviderError(
            "Stream failed",
            provider=self.name,
            error_code="HTTP_503",
            retryable=False,
        )
        yield ""  # pragma: no cover


class CapturingLLMProvider(LLMProvider):
    """Records outbound messages and charges a configurable USD cost."""

    name = "mock"

    def __init__(self, *, cost_per_call: float = 0.0) -> None:
        self.cost_per_call = cost_per_call
        self.captured_messages: list[list[LLMMessage]] = []

    async def generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        json_mode: bool = False,
        response_schema: dict[str, Any] | None = None,
        cache_key: str | None = None,
    ) -> LLMResponse:
        self.captured_messages.append(messages)
        return LLMResponse(
            text="Verstanden.",
            provider=self.name,
            model=model or "mock-llm-v1",
            input_tokens=100,
            output_tokens=50,
            cost_usd=self.cost_per_call,
        )

    async def stream_generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        cache_key: str | None = None,
    ) -> AsyncIterator[str]:
        self.captured_messages.append(messages)
        yield "Hallo "
        yield "Welt!"


@pytest.mark.asyncio
async def test_gateway_failover_from_gemini_missing_key_to_mock() -> None:
    """When GEMINI_API_KEY is empty, Gemini raises MISSING_API_KEY and gateway fails over to mock."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="gemini",
        AI_FALLBACK_PROVIDER="mock",
        GEMINI_API_KEY="",
        AI_RETRY_BASE_DELAY_SEC=0.0,
    )
    gw = AIGateway(settings=settings)
    resp = await gw.generate(
        [LLMMessage(role="user", content="Guten Tag, ich möchte B1 üben.")],
        trace_id="trace-failover-1",
    )
    assert resp.provider == "mock"
    assert len(gw.request_logs) == 2
    assert gw.request_logs[0].provider == "gemini"
    assert gw.request_logs[0].error_code == "MISSING_API_KEY"
    assert gw.request_logs[1].provider == "mock"
    assert gw.request_logs[1].error_code is None


@pytest.mark.asyncio
async def test_gateway_exponential_retry_succeeds_before_failover() -> None:
    """Transient retryable failures retry on primary and succeed without failing over."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="gemini",
        AI_FALLBACK_PROVIDER="mock",
        AI_MAX_RETRIES=2,
        AI_RETRY_BASE_DELAY_SEC=0.0,
    )
    flaky = FlakyLLMProvider(fail_times=2, retryable=True)
    gw = AIGateway(
        settings=settings,
        llm_providers={"gemini": flaky, "mock": MockLLMProvider()},
    )
    resp = await gw.generate([LLMMessage(role="user", content="Hallo!")])
    assert resp.provider == "gemini"
    assert flaky.calls == 3


@pytest.mark.asyncio
async def test_circuit_breaker_opens_and_skips_broken_primary() -> None:
    """After threshold failures, circuit breaker opens and routes directly to fallback."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="gemini",
        AI_FALLBACK_PROVIDER="mock",
        AI_MAX_RETRIES=0,
        CIRCUIT_BREAKER_FAILURE_THRESHOLD=2,
        CIRCUIT_BREAKER_RECOVERY_SECONDS=60.0,
    )
    broken = FlakyLLMProvider(fail_times=100, retryable=False)
    gw = AIGateway(
        settings=settings,
        llm_providers={"gemini": broken, "mock": MockLLMProvider()},
    )

    # First 2 calls hit broken primary and fail over to mock
    for _ in range(2):
        res = await gw.generate([LLMMessage(role="user", content="Test")])
        assert res.provider == "mock"
    assert broken.calls == 2
    assert gw.circuit_breakers["llm:gemini"].state == "open"

    # 3rd call must skip broken primary completely due to open circuit breaker
    res3 = await gw.generate([LLMMessage(role="user", content="Test 3")])
    assert res3.provider == "mock"
    assert broken.calls == 2
    assert any(log.error_code == "CIRCUIT_OPEN" for log in gw.request_logs)


def test_circuit_breaker_state_transitions() -> None:
    cb = CircuitBreaker(failure_threshold=2, recovery_timeout_sec=0.01)
    assert cb.state == "closed"
    cb.record_failure()
    assert cb.state == "closed"
    cb.record_failure()
    assert cb.state == "open"
    cb.record_success()
    assert cb.state == "closed"


@pytest.mark.asyncio
async def test_session_budget_soft_wrap_up_and_hard_cap() -> None:
    """Session triggers soft_wrap_up at >=85% budget and raises BudgetExceededError at 100%."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="mock",
        AI_FALLBACK_PROVIDER="mock",
        AI_SESSION_BUDGET_USD=0.20,
        AI_SESSION_SOFT_CAP_RATIO=0.80,
    )
    capturing = CapturingLLMProvider(cost_per_call=0.09)
    gw = AIGateway(settings=settings, llm_providers={"mock": capturing})

    await gw.generate([LLMMessage(role="user", content="Turn 1")], session_id="sess-1")
    st1 = gw.get_budget_status("sess-1")
    assert st1.soft_wrap_up is False
    assert st1.hard_limit_reached is False

    await gw.generate([LLMMessage(role="user", content="Turn 2")], session_id="sess-1")
    st2 = gw.get_budget_status("sess-1")
    assert st2.spent_usd == pytest.approx(0.18)
    assert st2.soft_wrap_up is True
    assert st2.hard_limit_reached is False

    await gw.generate([LLMMessage(role="user", content="Turn 3")], session_id="sess-1")
    st3 = gw.get_budget_status("sess-1")
    assert st3.hard_limit_reached is True

    # Next regular turn is blocked
    with pytest.raises(BudgetExceededError):
        await gw.generate([LLMMessage(role="user", content="Turn 4")], session_id="sess-1")

    # Explicit wrap-up call is still allowed so examiner can close politely
    wrap_resp = await gw.generate(
        [LLMMessage(role="user", content="Abschluss")],
        session_id="sess-1",
        allow_wrap_up=True,
    )
    assert wrap_resp.text == "Verstanden."


@pytest.mark.asyncio
async def test_pii_stripping_before_external_provider_call() -> None:
    """Emails, Uzbek/German phone numbers, passport IDs, and introduced names are redacted (TZ 9.2)."""
    text = (
        "Mein Name ist Dilshod Karimov. Meine E-Mail ist dilshod@example.uz, "
        "Telefon +998 90 123 45 67 und Pass AA1234567."
    )
    redacted, found = PIIGuard.strip_text(text)
    assert "dilshod@example.uz" not in redacted
    assert "998" not in redacted
    assert "AA1234567" not in redacted
    assert "Dilshod Karimov" not in redacted
    assert set(found) == {"email", "phone", "passport", "name_intro"}

    settings = get_settings(AI_PRIMARY_PROVIDER="mock", AI_FALLBACK_PROVIDER="mock")
    capturing = CapturingLLMProvider()
    gw = AIGateway(settings=settings, llm_providers={"mock": capturing})
    await gw.generate([LLMMessage(role="user", content=text)])
    outbound = capturing.captured_messages[0][0].content
    assert "[REDACTED_EMAIL]" in outbound
    assert "[REDACTED_PHONE]" in outbound
    assert "[REDACTED_ID]" in outbound
    assert "[REDACTED_NAME]" in outbound


@pytest.mark.asyncio
async def test_streaming_failover_and_stt_tts_pronunciation() -> None:
    """Gateway streams with failover and supports STT, TTS, and Pronunciation providers."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="gemini",
        AI_FALLBACK_PROVIDER="mock",
    )
    gw = AIGateway(
        settings=settings,
        llm_providers={"gemini": FlakyLLMProvider(retryable=False), "mock": CapturingLLMProvider()},
    )
    chunks = [
        c async for c in gw.stream_generate([LLMMessage(role="user", content="Hallo")])
    ]
    assert "".join(chunks) == "Hallo Welt!"

    transcript = await gw.transcribe(b"MOCK_AUDIO:Ich habe gegangen nach die Schule.", session_id="s-media")
    assert "habe gegangen" in transcript.text
    assert transcript.verbatim_mode is True

    pron = await gw.evaluate_pronunciation(b"audio", reference_text=transcript.text, session_id="s-media")
    assert pron.is_beta is True
    assert 0.0 <= pron.overall_score <= 100.0

    tts_chunks = [c async for c in gw.synthesize("Guten Tag!", session_id="s-media")]
    assert len(tts_chunks) >= 1
    assert tts_chunks[-1].is_final is True


@pytest.mark.asyncio
async def test_stream_and_audio_calls_record_session_budget_usage() -> None:
    """stream_generate and assess_audio both charge SessionBudgetTracker and enforce caps."""
    settings = get_settings(
        AI_PRIMARY_PROVIDER="mock",
        AI_FALLBACK_PROVIDER="mock",
        AI_SESSION_MAX_TOKENS=10,
    )
    gw = AIGateway(settings=settings)

    chunks = [
        c
        async for c in gw.stream_generate(
            [LLMMessage(role="user", content="Guten Tag, ich lerne Deutsch für B1.")],
            session_id="sess-stream-cap",
        )
    ]
    assert chunks
    st = gw.get_budget_status("sess-stream-cap")
    assert st.total_tokens >= 10
    assert st.hard_limit_reached is True

    with pytest.raises(BudgetExceededError):
        await gw.assess_audio(
            b"WAV_BYTES",
            prompt="Prüfe diese Aufnahme",
            session_id="sess-stream-cap",
        )

    # Fresh session records assess_audio token usage
    resp = await gw.assess_audio(
        b"WAV_BYTES",
        prompt="Prüfe diese Aufnahme bitte genau.",
        session_id="sess-audio-cap",
    )
    assert resp.provider == "mock"
    st_audio = gw.get_budget_status("sess-audio-cap")
    assert st_audio.total_tokens == resp.input_tokens + resp.output_tokens
