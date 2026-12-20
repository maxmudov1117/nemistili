"""Abstract provider interfaces and structured error hierarchy."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from typing import Any

from ai_gateway.schemas import (
    LLMMessage,
    LLMResponse,
    PronunciationResult,
    TTSChunk,
    VerbatimTranscript,
)


class ProviderError(Exception):
    """Structured error raised by any AI provider."""

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        error_code: str,
        retryable: bool = False,
        status_code: int | None = None,
    ) -> None:
        super().__init__(message)
        self.provider = provider
        self.error_code = error_code
        self.retryable = retryable
        self.status_code = status_code

    def __repr__(self) -> str:
        return (
            f"ProviderError(provider={self.provider!r}, error_code={self.error_code!r}, "
            f"retryable={self.retryable!r}, status_code={self.status_code!r})"
        )


class STTProvider(ABC):
    """Speech-to-Text provider interface (TZ 4.3 learner-speech verbatim fidelity)."""

    name: str = "base_stt"

    @abstractmethod
    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "de",
        preserve_errors: bool = True,
        mime_type: str = "audio/wav",
    ) -> VerbatimTranscript:
        """Transcribe learner audio while preserving grammar mistakes and word timestamps."""


class LLMProvider(ABC):
    """Large Language Model provider interface (Examiner, Assessor, Audio 2nd opinion)."""

    name: str = "base_llm"

    @abstractmethod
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
        """Run a single text or structured-JSON completion."""

    @abstractmethod
    async def stream_generate(
        self,
        messages: list[LLMMessage],
        *,
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        cache_key: str | None = None,
    ) -> AsyncIterator[str]:
        """Yield streamed text chunks."""
        if False:  # pragma: no cover - typing helper for async generator
            yield ""

    async def assess_audio(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/wav",
        prompt: str,
        model: str | None = None,
        temperature: float = 0.1,
    ) -> LLMResponse:
        """Audio-capable LLM second opinion for learner speech (TZ 4.3)."""
        raise ProviderError(
            f"Provider {self.name} does not support native audio assessment",
            provider=self.name,
            error_code="AUDIO_NOT_SUPPORTED",
            retryable=False,
        )


class TTSProvider(ABC):
    """Text-to-Speech provider interface."""

    name: str = "base_tts"

    @abstractmethod
    async def synthesize(
        self,
        text: str,
        *,
        voice: str = "de-DE-examiner",
        speaking_rate: float = 1.0,
    ) -> AsyncIterator[TTSChunk]:
        """Stream synthesized German speech chunks."""
        if False:  # pragma: no cover
            yield TTSChunk(audio_bytes=b"", sequence=0, is_final=True)


class PronunciationProvider(ABC):
    """Dedicated German acoustic pronunciation assessment provider (TZ 4.4)."""

    name: str = "base_pronunciation"

    @abstractmethod
    async def evaluate(
        self,
        audio_bytes: bytes,
        *,
        reference_text: str,
        language: str = "de-DE",
    ) -> PronunciationResult:
        """Evaluate acoustic pronunciation, fluency, and German phoneme accuracy."""
