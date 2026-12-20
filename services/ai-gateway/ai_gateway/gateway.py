"""Provider-agnostic AI Gateway with circuit breaker, retries, budget guard, and PII stripping."""

from __future__ import annotations

import asyncio
import re
import time
import uuid
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Any

from ai_gateway.config import Settings, get_settings
from ai_gateway.providers.base import (
    LLMProvider,
    PronunciationProvider,
    ProviderError,
    STTProvider,
    TTSProvider,
)
from ai_gateway.providers.gemini import GeminiLLMProvider
from ai_gateway.providers.mock import (
    MockLLMProvider,
    MockPronunciationProvider,
    MockSTTProvider,
    MockTTSProvider,
)
from ai_gateway.schemas import (
    AIRequestLog,
    BudgetStatus,
    LLMMessage,
    LLMResponse,
    PronunciationResult,
    TTSChunk,
    VerbatimTranscript,
)


class BudgetExceededError(Exception):
    """Raised when a session exceeds its hard USD, token, or audio budget."""

    def __init__(self, status: BudgetStatus) -> None:
        super().__init__(
            f"Session {status.session_id} exceeded hard AI budget "
            f"(usd={status.spent_usd:.4f}/{status.budget_usd:.4f}, "
            f"tokens={status.total_tokens}/{status.max_tokens}, "
            f"audio={status.audio_seconds:.1f}/{status.max_audio_seconds:.1f}s)"
        )
        self.status = status


# ---------------------------------------------------------------------------
# PII Stripping Guard (TZ 9.2)
# ---------------------------------------------------------------------------

_PII_PATTERNS: list[tuple[str, re.Pattern[str], str]] = [
    (
        "email",
        re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b"),
        "[REDACTED_EMAIL]",
    ),
    (
        "phone",
        re.compile(
            r"(?<!\w)(?:\+998|\+49|\+7|\+1|00998|0049)?[\s\-()]*\d{2,4}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}(?!\w)"
        ),
        "[REDACTED_PHONE]",
    ),
    (
        "passport",
        re.compile(r"\b[A-Z]{2}\s?\d{7}\b"),
        "[REDACTED_ID]",
    ),
    (
        "name_intro",
        re.compile(
            r"\b((?:mein\s+name\s+ist|ich\s+heiße|ich\s+heisse|mening\s+ismim|ismim)\s+)"
            r"([A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+){0,2})",
            re.IGNORECASE,
        ),
        r"\1[REDACTED_NAME]",
    ),
]


class PIIGuard:
    """Strips PII (emails, phone numbers, IDs, self-introduced names) before external AI calls."""

    @staticmethod
    def strip_text(text: str) -> tuple[str, list[str]]:
        redacted = text
        found: list[str] = []
        for label, pattern, replacement in _PII_PATTERNS:
            new_text, count = pattern.subn(replacement, redacted)
            if count > 0:
                found.append(label)
                redacted = new_text
        return redacted, found

    @classmethod
    def strip_messages(cls, messages: list[LLMMessage]) -> tuple[list[LLMMessage], list[str]]:
        cleaned: list[LLMMessage] = []
        all_found: set[str] = set()
        for msg in messages:
            if msg.role == "system":
                cleaned.append(msg)
                continue
            new_content, found = cls.strip_text(msg.content)
            all_found.update(found)
            cleaned.append(LLMMessage(role=msg.role, content=new_content))
        return cleaned, sorted(all_found)


# ---------------------------------------------------------------------------
# Circuit Breaker (TZ 4.1)
# ---------------------------------------------------------------------------


@dataclass
class CircuitBreaker:
    """Per-provider closed / open / half-open circuit breaker."""

    failure_threshold: int = 3
    recovery_timeout_sec: float = 30.0
    _failure_count: int = 0
    _opened_at: float | None = None
    _state: str = "closed"

    @property
    def state(self) -> str:
        if self._state == "open" and self._opened_at is not None:
            if (time.monotonic() - self._opened_at) >= self.recovery_timeout_sec:
                return "half_open"
        return self._state

    def allow_request(self) -> bool:
        return self.state in {"closed", "half_open"}

    def record_success(self) -> None:
        self._failure_count = 0
        self._opened_at = None
        self._state = "closed"

    def record_failure(self) -> None:
        self._failure_count += 1
        if self._failure_count >= self.failure_threshold:
            self._state = "open"
            self._opened_at = time.monotonic()


# ---------------------------------------------------------------------------
# Per-Session Budget Guard (TZ 4.6)
# ---------------------------------------------------------------------------


@dataclass
class _SessionUsage:
    spent_usd: float = 0.0
    total_tokens: int = 0
    audio_seconds: float = 0.0


@dataclass
class SessionBudgetTracker:
    """Tracks per-session USD, token, and audio usage with soft wrap-up & hard caps."""

    budget_usd: float
    soft_cap_ratio: float
    max_tokens: int
    max_audio_seconds: float
    _sessions: dict[str, _SessionUsage] = field(default_factory=dict)

    def get_status(self, session_id: str) -> BudgetStatus:
        usage = self._sessions.get(session_id, _SessionUsage())
        usd_ratio = usage.spent_usd / self.budget_usd
        tok_ratio = usage.total_tokens / self.max_tokens
        aud_ratio = usage.audio_seconds / self.max_audio_seconds
        max_ratio = max(usd_ratio, tok_ratio, aud_ratio)

        hard_limit = (
            usage.spent_usd >= self.budget_usd
            or usage.total_tokens >= self.max_tokens
            or usage.audio_seconds >= self.max_audio_seconds
        )
        soft_wrap_up = (max_ratio >= self.soft_cap_ratio) or hard_limit

        return BudgetStatus(
            session_id=session_id,
            spent_usd=round(usage.spent_usd, 6),
            budget_usd=self.budget_usd,
            total_tokens=usage.total_tokens,
            max_tokens=self.max_tokens,
            audio_seconds=round(usage.audio_seconds, 2),
            max_audio_seconds=self.max_audio_seconds,
            soft_wrap_up=soft_wrap_up,
            hard_limit_reached=hard_limit,
        )

    def record_usage(
        self,
        session_id: str,
        *,
        cost_usd: float = 0.0,
        tokens: int = 0,
        audio_seconds: float = 0.0,
    ) -> BudgetStatus:
        usage = self._sessions.setdefault(session_id, _SessionUsage())
        usage.spent_usd += max(0.0, cost_usd)
        usage.total_tokens += max(0, tokens)
        usage.audio_seconds += max(0.0, audio_seconds)
        return self.get_status(session_id)


# ---------------------------------------------------------------------------
# Provider-Agnostic AI Gateway (TZ 4.1)
# ---------------------------------------------------------------------------


class AIGateway:
    """Unified provider-agnostic gateway with failover, retries, circuit breakers, and logging."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        llm_providers: dict[str, LLMProvider] | None = None,
        stt_providers: dict[str, STTProvider] | None = None,
        tts_providers: dict[str, TTSProvider] | None = None,
        pronunciation_providers: dict[str, PronunciationProvider] | None = None,
        log_sink: Callable[[AIRequestLog], None] | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.llm_providers: dict[str, LLMProvider] = llm_providers or {
            "gemini": GeminiLLMProvider(self.settings),
            "mock": MockLLMProvider(),
        }
        self.stt_providers: dict[str, STTProvider] = stt_providers or {
            "mock": MockSTTProvider(),
        }
        self.tts_providers: dict[str, TTSProvider] = tts_providers or {
            "mock": MockTTSProvider(),
        }
        self.pronunciation_providers: dict[str, PronunciationProvider] = (
            pronunciation_providers or {"mock": MockPronunciationProvider()}
        )

        self.circuit_breakers: dict[str, CircuitBreaker] = {}
        self.budget_tracker = SessionBudgetTracker(
            budget_usd=self.settings.ai_session_budget_usd,
            soft_cap_ratio=self.settings.ai_session_soft_cap_ratio,
            max_tokens=self.settings.ai_session_max_tokens,
            max_audio_seconds=self.settings.ai_session_max_audio_seconds,
        )
        self.request_logs: list[AIRequestLog] = []
        self._log_sink = log_sink

    def _breaker(self, key: str) -> CircuitBreaker:
        if key not in self.circuit_breakers:
            self.circuit_breakers[key] = CircuitBreaker(
                failure_threshold=self.settings.circuit_breaker_failure_threshold,
                recovery_timeout_sec=self.settings.circuit_breaker_recovery_seconds,
            )
        return self.circuit_breakers[key]

    def _record_log(self, entry: AIRequestLog) -> None:
        self.request_logs.append(entry)
        if self._log_sink is not None:
            self._log_sink(entry)

    def _check_budget(self, session_id: str | None, *, allow_wrap_up: bool = False) -> BudgetStatus | None:
        if not session_id:
            return None
        status = self.budget_tracker.get_status(session_id)
        if status.hard_limit_reached and not allow_wrap_up:
            raise BudgetExceededError(status)
        return status

    def get_budget_status(self, session_id: str) -> BudgetStatus:
        return self.budget_tracker.get_status(session_id)

    def _llm_route_order(self) -> list[str]:
        order = [self.settings.ai_primary_provider]
        if self.settings.ai_fallback_provider not in order:
            order.append(self.settings.ai_fallback_provider)
        return [name for name in order if name in self.llm_providers]

    async def generate(
        self,
        messages: list[LLMMessage],
        *,
        session_id: str | None = None,
        trace_id: str | None = None,
        prompt_version: str = "v1",
        model: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        json_mode: bool = False,
        response_schema: dict[str, Any] | None = None,
        cache_key: str | None = None,
        allow_wrap_up: bool = False,
    ) -> LLMResponse:
        """Generate LLM response with PII stripping, retries, circuit breaker, and failover."""
        self._check_budget(session_id, allow_wrap_up=allow_wrap_up)
        clean_messages, _ = PIIGuard.strip_messages(messages)
        req_trace = trace_id or uuid.uuid4().hex[:16]
        last_error: Exception | None = None

        for provider_name in self._llm_route_order():
            provider = self.llm_providers[provider_name]
            breaker = self._breaker(f"llm:{provider_name}")
            if not breaker.allow_request():
                self._record_log(
                    AIRequestLog(
                        provider=provider_name,
                        model=model or "unknown",
                        prompt_version=prompt_version,
                        latency_ms=0.0,
                        error_code="CIRCUIT_OPEN",
                        trace_id=req_trace,
                    )
                )
                continue

            for attempt in range(self.settings.ai_max_retries + 1):
                started = time.perf_counter()
                try:
                    resp = await asyncio.wait_for(
                        provider.generate(
                            clean_messages,
                            model=model,
                            temperature=temperature,
                            max_tokens=max_tokens,
                            json_mode=json_mode,
                            response_schema=response_schema,
                            cache_key=cache_key,
                        ),
                        timeout=self.settings.ai_timeout_seconds,
                    )
                    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                    breaker.record_success()
                    self._record_log(
                        AIRequestLog(
                            provider=resp.provider,
                            model=resp.model,
                            prompt_version=prompt_version,
                            input_tokens=resp.input_tokens,
                            output_tokens=resp.output_tokens,
                            latency_ms=latency_ms,
                            cost_usd=resp.cost_usd,
                            error_code=None,
                            trace_id=req_trace,
                        )
                    )
                    if session_id:
                        self.budget_tracker.record_usage(
                            session_id,
                            cost_usd=resp.cost_usd,
                            tokens=resp.input_tokens + resp.output_tokens,
                        )
                    return resp
                except asyncio.TimeoutError as exc:
                    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                    last_error = ProviderError(
                        "LLM call timed out",
                        provider=provider_name,
                        error_code="TIMEOUT",
                        retryable=True,
                    )
                    breaker.record_failure()
                    self._record_log(
                        AIRequestLog(
                            provider=provider_name,
                            model=model or "unknown",
                            prompt_version=prompt_version,
                            latency_ms=latency_ms,
                            error_code="TIMEOUT",
                            trace_id=req_trace,
                        )
                    )
                    if attempt < self.settings.ai_max_retries:
                        await asyncio.sleep(self.settings.ai_retry_base_delay_sec * (2**attempt))
                        continue
                    break
                except ProviderError as exc:
                    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                    last_error = exc
                    breaker.record_failure()
                    self._record_log(
                        AIRequestLog(
                            provider=provider_name,
                            model=model or "unknown",
                            prompt_version=prompt_version,
                            latency_ms=latency_ms,
                            error_code=exc.error_code,
                            trace_id=req_trace,
                        )
                    )
                    if exc.retryable and attempt < self.settings.ai_max_retries:
                        await asyncio.sleep(self.settings.ai_retry_base_delay_sec * (2**attempt))
                        continue
                    break

        if isinstance(last_error, ProviderError):
            raise last_error
        raise ProviderError(
            "All LLM providers failed or have open circuit breakers",
            provider="gateway",
            error_code="ALL_PROVIDERS_FAILED",
            retryable=False,
        )

    async def stream_generate(
        self,
        messages: list[LLMMessage],
        *,
        session_id: str | None = None,
        trace_id: str | None = None,
        prompt_version: str = "v1",
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        cache_key: str | None = None,
        allow_wrap_up: bool = False,
    ) -> AsyncIterator[str]:
        """Stream LLM text with PII stripping and automatic failover to fallback provider."""
        self._check_budget(session_id, allow_wrap_up=allow_wrap_up)
        clean_messages, _ = PIIGuard.strip_messages(messages)
        req_trace = trace_id or uuid.uuid4().hex[:16]
        last_error: Exception | None = None

        for provider_name in self._llm_route_order():
            provider = self.llm_providers[provider_name]
            breaker = self._breaker(f"llm:{provider_name}")
            if not breaker.allow_request():
                continue

            started = time.perf_counter()
            yielded_any = False
            chunks_count = 0
            try:
                async for piece in provider.stream_generate(
                    clean_messages,
                    model=model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    cache_key=cache_key,
                ):
                    yielded_any = True
                    chunks_count += 1
                    yield piece
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                breaker.record_success()
                est_input_tokens = sum(max(1, len(m.content.split())) for m in clean_messages)
                self._record_log(
                    AIRequestLog(
                        provider=provider_name,
                        model=model or "stream",
                        prompt_version=prompt_version,
                        input_tokens=est_input_tokens,
                        output_tokens=chunks_count,
                        latency_ms=latency_ms,
                        error_code=None,
                        trace_id=req_trace,
                    )
                )
                if session_id:
                    self.budget_tracker.record_usage(
                        session_id,
                        tokens=est_input_tokens + chunks_count,
                    )
                return
            except ProviderError as exc:
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                breaker.record_failure()
                self._record_log(
                    AIRequestLog(
                        provider=provider_name,
                        model=model or "stream",
                        prompt_version=prompt_version,
                        latency_ms=latency_ms,
                        error_code=exc.error_code,
                        trace_id=req_trace,
                    )
                )
                last_error = exc
                if yielded_any:
                    raise
                continue

        if isinstance(last_error, ProviderError):
            raise last_error
        raise ProviderError(
            "All streaming LLM providers failed",
            provider="gateway",
            error_code="ALL_PROVIDERS_FAILED",
        )

    async def assess_audio(
        self,
        audio_bytes: bytes,
        *,
        prompt: str,
        mime_type: str = "audio/wav",
        session_id: str | None = None,
        trace_id: str | None = None,
        prompt_version: str = "audio_second_opinion_v1",
    ) -> LLMResponse:
        """Invoke audio-capable LLM second opinion with PII stripping and failover."""
        self._check_budget(session_id)
        clean_prompt, _ = PIIGuard.strip_text(prompt)
        req_trace = trace_id or uuid.uuid4().hex[:16]
        last_error: Exception | None = None

        for provider_name in self._llm_route_order():
            provider = self.llm_providers[provider_name]
            breaker = self._breaker(f"audio:{provider_name}")
            if not breaker.allow_request():
                continue
            started = time.perf_counter()
            try:
                resp = await asyncio.wait_for(
                    provider.assess_audio(
                        audio_bytes,
                        mime_type=mime_type,
                        prompt=clean_prompt,
                    ),
                    timeout=self.settings.ai_timeout_seconds,
                )
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                breaker.record_success()
                self._record_log(
                    AIRequestLog(
                        provider=resp.provider,
                        model=resp.model,
                        prompt_version=prompt_version,
                        input_tokens=resp.input_tokens,
                        output_tokens=resp.output_tokens,
                        latency_ms=latency_ms,
                        cost_usd=resp.cost_usd,
                        error_code=None,
                        trace_id=req_trace,
                    )
                )
                if session_id:
                    self.budget_tracker.record_usage(
                        session_id,
                        cost_usd=resp.cost_usd,
                        tokens=resp.input_tokens + resp.output_tokens,
                    )
                return resp
            except ProviderError as exc:
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                breaker.record_failure()
                self._record_log(
                    AIRequestLog(
                        provider=provider_name,
                        model="audio",
                        prompt_version=prompt_version,
                        latency_ms=latency_ms,
                        error_code=exc.error_code,
                        trace_id=req_trace,
                    )
                )
                last_error = exc
                continue

        if isinstance(last_error, ProviderError):
            raise last_error
        raise ProviderError(
            "All audio-capable LLM providers failed",
            provider="gateway",
            error_code="ALL_PROVIDERS_FAILED",
        )

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "de",
        preserve_errors: bool = True,
        session_id: str | None = None,
        trace_id: str | None = None,
    ) -> VerbatimTranscript:
        """Transcribe learner audio using verbatim STT provider."""
        self._check_budget(session_id)
        req_trace = trace_id or uuid.uuid4().hex[:16]
        provider_name = self.settings.stt_provider
        provider = self.stt_providers.get(provider_name) or self.stt_providers["mock"]
        started = time.perf_counter()
        transcript = await provider.transcribe(
            audio_bytes,
            language=language,
            preserve_errors=preserve_errors,
        )
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
        self._record_log(
            AIRequestLog(
                provider=provider.name,
                model="stt-verbatim",
                prompt_version="stt_v1",
                latency_ms=latency_ms,
                error_code=None,
                trace_id=req_trace,
            )
        )
        if session_id:
            self.budget_tracker.record_usage(
                session_id,
                audio_seconds=transcript.duration_sec,
            )
        return transcript

    async def synthesize(
        self,
        text: str,
        *,
        voice: str = "de-DE-examiner",
        session_id: str | None = None,
    ) -> AsyncIterator[TTSChunk]:
        """Synthesize examiner German speech."""
        self._check_budget(session_id, allow_wrap_up=True)
        provider = self.tts_providers.get(self.settings.tts_provider) or self.tts_providers["mock"]
        async for chunk in provider.synthesize(text, voice=voice):
            yield chunk

    async def evaluate_pronunciation(
        self,
        audio_bytes: bytes,
        *,
        reference_text: str,
        language: str = "de-DE",
        session_id: str | None = None,
        trace_id: str | None = None,
    ) -> PronunciationResult:
        """Evaluate acoustic pronunciation via dedicated German pronunciation provider."""
        self._check_budget(session_id)
        clean_ref, _ = PIIGuard.strip_text(reference_text)
        req_trace = trace_id or uuid.uuid4().hex[:16]
        provider = (
            self.pronunciation_providers.get(self.settings.pronunciation_provider)
            or self.pronunciation_providers["mock"]
        )
        started = time.perf_counter()
        result = await provider.evaluate(
            audio_bytes,
            reference_text=clean_ref,
            language=language,
        )
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
        self._record_log(
            AIRequestLog(
                provider=provider.name,
                model="pronunciation-de",
                prompt_version="pronunciation_v1",
                latency_ms=latency_ms,
                error_code=None,
                trace_id=req_trace,
            )
        )
        return result
