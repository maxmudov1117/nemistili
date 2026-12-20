from __future__ import annotations

import base64
import logging
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any
from xml.sax.saxutils import escape as xml_escape

import httpx

from app.config import Settings
from app.protocol import AudioCodec, ExamMode, ExaminerPhase
from app.telemetry import metrics

logger = logging.getLogger(__name__)


class ProviderError(RuntimeError):
    """Raised when a single AI provider call fails."""


class AllProvidersFailedError(RuntimeError):
    """Raised when both primary and fallback providers fail for a stage."""

    def __init__(self, stage: str, errors: list[str]) -> None:
        self.stage = stage
        self.errors = errors
        super().__init__(f"All {stage} providers failed: {'; '.join(errors)}")


# ---------------------------------------------------------------------------
# STT Providers
# ---------------------------------------------------------------------------


@dataclass
class STTResult:
    text: str
    confidence: float
    provider: str
    is_final: bool = True


class STTProvider(ABC):
    name: str

    @abstractmethod
    async def transcribe_partial(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        ...

    @abstractmethod
    async def transcribe_final(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        ...


class MockStreamingSTTProvider(STTProvider):
    """Deterministic low-latency streaming STT for local/dev/fallback usage."""

    def __init__(self, name: str = "mock-stt") -> None:
        self.name = name

    async def transcribe_partial(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        if hint:
            words = hint.split()
            partial = " ".join(words[: max(1, len(words) // 2)])
            return STTResult(text=partial, confidence=0.84, provider=self.name, is_final=False)
        return STTResult(
            text="Ich möchte kurz ...",
            confidence=0.80,
            provider=self.name,
            is_final=False,
        )

    async def transcribe_final(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        if hint and hint.strip():
            return STTResult(text=hint.strip(), confidence=0.95, provider=self.name, is_final=True)
        # Fallback synthetic German utterance derived deterministically from payload size
        sample_utterances = (
            "Guten Tag, ich bin bereit für die Prüfung.",
            "Meiner Meinung nach ist dieses Thema sehr wichtig für Jugendliche und Familien.",
            "Einerseits gibt es viele Vorteile, andererseits muss man auch die Risiken bedenken.",
            "Vielen Dank für Ihre Frage. Ich würde vorschlagen, dass wir einen Kompromiss finden.",
        )
        idx = len(audio_bytes) % len(sample_utterances)
        return STTResult(text=sample_utterances[idx], confidence=0.92, provider=self.name, is_final=True)


class DeepgramVerbatimSTTProvider(STTProvider):
    """Deepgram Nova-2 German STT configured with smart_format=false for verbatim error preservation."""

    name = "deepgram-nova2-de"

    def __init__(
        self,
        api_key: str,
        client: httpx.AsyncClient | None = None,
        timeout: float = 8.0,
    ) -> None:
        self.api_key = api_key
        self.client = client
        self.timeout = timeout

    async def _call_deepgram(self, audio_bytes: bytes, *, is_final: bool) -> STTResult:
        if not self.api_key:
            raise ProviderError("DEEPGRAM_API_KEY is not configured")
        if self.client is None:
            raise ProviderError("HTTP client is not configured for DeepgramVerbatimSTTProvider")

        try:
            resp = await self.client.post(
                "https://api.deepgram.com/v1/listen",
                params={
                    "model": "nova-2",
                    "language": "de",
                    "smart_format": "false",
                    "punctuate": "true",
                },
                headers={
                    "Authorization": f"Token {self.api_key}",
                    "Content-Type": "audio/webm",
                },
                content=audio_bytes,
                timeout=self.timeout,
            )
            if resp.status_code >= 400:
                raise ProviderError(f"Deepgram HTTP {resp.status_code}: {resp.text[:200]}")
            data = resp.json()
            alt = data["results"]["channels"][0]["alternatives"][0]
            transcript = (alt.get("transcript") or "").strip()
            confidence = float(alt.get("confidence", 0.9))
            return STTResult(text=transcript, confidence=confidence, provider=self.name, is_final=is_final)
        except ProviderError:
            raise
        except Exception as exc:
            raise ProviderError(f"Deepgram request failed: {exc}") from exc

    async def transcribe_partial(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        return await self._call_deepgram(audio_bytes, is_final=False)

    async def transcribe_final(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        return await self._call_deepgram(audio_bytes, is_final=True)


# ---------------------------------------------------------------------------
# LLM Providers
# ---------------------------------------------------------------------------


class LLMProvider(ABC):
    name: str

    @abstractmethod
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
        ...


class GeminiLLMProvider(LLMProvider):
    """Gemini REST streaming/generation provider using a warm httpx.AsyncClient."""

    name = "gemini"

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-3.5-flash-lite",
        client: httpx.AsyncClient | None = None,
        timeout: float = 8.0,
    ) -> None:
        self.api_key = api_key
        self.model = model or "gemini-3.5-flash-lite"
        self.client = client
        self.timeout = timeout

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
        if not self.api_key:
            raise ProviderError("GEMINI_API_KEY is not configured")
        if self.client is None:
            raise ProviderError("HTTP client is not configured for GeminiLLMProvider")

        contents: list[dict[str, Any]] = []
        for turn in history[-8:]:
            role = "user" if turn.get("role") == "user" else "model"
            contents.append({"role": role, "parts": [{"text": turn.get("text", "")}]})
        contents.append({"role": "user", "parts": [{"text": user_text}]})

        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.4 if mode == ExamMode.EXAM_SIMULATION else 0.6,
                "maxOutputTokens": 180,
            },
        }
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent"
        )
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        try:
            response = await self.client.post(
                url,
                json=payload,
                headers=headers,
                timeout=self.timeout,
            )
            if response.status_code >= 400:
                raise ProviderError(f"Gemini HTTP {response.status_code}: {response.text[:200]}")
            data = response.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise ProviderError("Gemini returned no candidates")
            parts = candidates[0].get("content", {}).get("parts", [])
            full_text = "".join(p.get("text", "") for p in parts).strip()
            if not full_text:
                raise ProviderError("Gemini returned empty response")
        except ProviderError:
            raise
        except Exception as exc:
            raise ProviderError(f"Gemini request failed: {exc}") from exc

        # Yield token/clause chunks to feed sentence-level TTS chunking
        words = full_text.split(" ")
        for idx, word in enumerate(words):
            suffix = " " if idx < len(words) - 1 else ""
            yield word + suffix


class MockGermanExaminerLLM(LLMProvider):
    """Deterministic German B1/B2 Examiner LLM used as zero-latency fallback or test double."""

    def __init__(self, name: str = "mock-llm") -> None:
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
        if mode == ExamMode.EXAM_SIMULATION:
            responses = {
                ExaminerPhase.INTRO: (
                    "Guten Tag und herzlich willkommen zur mündlichen Prüfung. "
                    "Bitte sagen Sie mir, sobald Sie bereit sind."
                ),
                ExaminerPhase.PREP: (
                    "Sie haben nun kurz Zeit zur Vorbereitung auf das Thema. "
                    "Bitte beginnen Sie, sobald Sie fertig sind."
                ),
                ExaminerPhase.ANSWER: (
                    "Vielen Dank. Bitte beginnen Sie jetzt mit Ihrem Beitrag zum Thema."
                ),
                ExaminerPhase.QA: (
                    "Danke für Ihre Ausführungen. "
                    "Könnten Sie bitte ein konkretes Beispiel aus Ihrem Alltag nennen?"
                ),
                ExaminerPhase.WRAP_UP: (
                    "Vielen Dank für das Gespräch. "
                    "Damit ist dieser Prüfungsteil beendet. Alles Gute!"
                ),
                ExaminerPhase.COMPLETED: (
                    "Die Prüfung ist abgeschlossen. Ihre Auswertung wird nun erstellt."
                ),
            }
            text = responses.get(phase, "Bitte fahren Sie fort.")
        else:
            responses = {
                ExaminerPhase.INTRO: (
                    "Hallo! Schön, dass du übst. "
                    "Wir gehen die Aufgabe Schritt für Schritt durch."
                ),
                ExaminerPhase.PREP: (
                    "Super! Nimm dir einen Moment zum Nachdenken. "
                    "Wenn du bereit bist, sag einfach Bescheid."
                ),
                ExaminerPhase.ANSWER: (
                    "Sehr gut gestartet! Versuche nun, einen klaren Vorteil und einen Nachteil zu nennen."
                ),
                ExaminerPhase.QA: (
                    "Gute Argumentation! Achte auf die Verbposition im Nebensatz mit 'weil'. "
                    "Was wäre deiner Meinung nach eine gute Alternative?"
                ),
                ExaminerPhase.WRAP_UP: (
                    "Toll gemacht! Du hast die Aufgabe strukturiert bearbeitet. "
                    "Gleich bekommst du dein detailliertes Feedback."
                ),
                ExaminerPhase.COMPLETED: (
                    "Übung abgeschlossen! Wir speichern deine Ergebnisse."
                ),
            }
            text = responses.get(phase, "Mach weiter, das klingt schon gut!")
            if hint:
                text = f"{text} Tipp: Nutze gerne das Redemittel '{hint}'."

        for token in text.split(" "):
            yield token + " "


# ---------------------------------------------------------------------------
# TTS Providers
# ---------------------------------------------------------------------------


class TTSProvider(ABC):
    name: str

    @abstractmethod
    async def synthesize_sentence(
        self,
        sentence: str,
        *,
        codec: AudioCodec = AudioCodec.OPUS,
    ) -> AsyncIterator[bytes]:
        ...


class MockStreamingTTSProvider(TTSProvider):
    """Low-latency mock TTS emitting valid binary audio frames per sentence."""

    def __init__(self, name: str = "mock-tts") -> None:
        self.name = name

    async def synthesize_sentence(
        self,
        sentence: str,
        *,
        codec: AudioCodec = AudioCodec.OPUS,
    ) -> AsyncIterator[bytes]:
        raw = f"AUDIO[{codec.value}]:{sentence}".encode("utf-8")
        # Split into 2 streaming chunks to exercise incremental playback
        mid = max(1, len(raw) // 2)
        yield raw[:mid]
        if mid < len(raw):
            yield raw[mid:]


class AzureNeuralTTSProvider(TTSProvider):
    """Official Azure Cognitive Services Neural TTS provider (de-DE)."""

    name = "azure-neural-tts"

    def __init__(
        self,
        api_key: str,
        region: str = "germanywestcentral",
        voice: str = "de-DE-KatjaNeural",
        client: httpx.AsyncClient | None = None,
        timeout: float = 8.0,
    ) -> None:
        self.api_key = api_key
        self.region = region or "germanywestcentral"
        self.voice = voice or "de-DE-KatjaNeural"
        self.client = client
        self.timeout = timeout

    async def synthesize_sentence(
        self,
        sentence: str,
        *,
        codec: AudioCodec = AudioCodec.OPUS,
    ) -> AsyncIterator[bytes]:
        if not self.api_key:
            raise ProviderError("AZURE_SPEECH_KEY is not configured")
        if self.client is None:
            raise ProviderError("HTTP client is not configured for AzureNeuralTTSProvider")

        output_fmt = (
            "ogg-24khz-16bit-mono-opus"
            if codec == AudioCodec.OPUS
            else "audio-24khz-48kbitrate-mono-mp3"
        )
        ssml = (
            f"<speak version='1.0' xml:lang='de-DE'>"
            f"<voice name='{xml_escape(self.voice)}'>{xml_escape(sentence)}</voice>"
            f"</speak>"
        )
        url = f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1"
        try:
            resp = await self.client.post(
                url,
                headers={
                    "Ocp-Apim-Subscription-Key": self.api_key,
                    "Content-Type": "application/ssml+xml",
                    "X-Microsoft-OutputFormat": output_fmt,
                    "User-Agent": "Sprachwerk-VoiceGateway/1.0",
                },
                content=ssml.encode("utf-8"),
                timeout=self.timeout,
            )
            if resp.status_code >= 400 or not resp.content:
                raise ProviderError(f"Azure TTS HTTP {resp.status_code}")
            raw = resp.content
        except ProviderError:
            raise
        except Exception as exc:
            raise ProviderError(f"Azure TTS request failed: {exc}") from exc

        chunk_size = 4096
        for i in range(0, len(raw), chunk_size):
            yield raw[i : i + chunk_size]


# ---------------------------------------------------------------------------
# Failover Manager
# ---------------------------------------------------------------------------


class FailoverManager:
    """Automatic primary -> backup failover across STT, LLM, and TTS stages."""

    def __init__(
        self,
        *,
        stt_providers: list[STTProvider],
        llm_providers: list[LLMProvider],
        tts_providers: list[TTSProvider],
    ) -> None:
        self.stt_providers = stt_providers
        self.llm_providers = llm_providers
        self.tts_providers = tts_providers

    @classmethod
    def from_settings(cls, settings: Settings, http_client: httpx.AsyncClient) -> "FailoverManager":
        stt_providers: list[STTProvider] = []
        if (settings.deepgram_api_key or "").strip():
            stt_providers.append(
                DeepgramVerbatimSTTProvider(
                    api_key=settings.deepgram_api_key.strip(),
                    client=http_client,
                    timeout=settings.provider_timeout_seconds,
                )
            )
        stt_providers.append(MockStreamingSTTProvider(name=f"{settings.ai_fallback_provider}-stt"))

        llm_providers: list[LLMProvider] = []
        if settings.ai_primary_provider.lower() == "gemini" and settings.gemini_api_key:
            llm_providers.append(
                GeminiLLMProvider(
                    api_key=settings.gemini_api_key,
                    model=settings.gemini_llm_model,
                    client=http_client,
                    timeout=settings.provider_timeout_seconds,
                )
            )
            llm_providers.append(MockGermanExaminerLLM(name=f"{settings.ai_fallback_provider}-llm"))
        else:
            llm_providers.append(MockGermanExaminerLLM(name=f"{settings.ai_primary_provider}-llm"))
            llm_providers.append(MockGermanExaminerLLM(name=f"{settings.ai_fallback_provider}-llm"))

        tts_providers: list[TTSProvider] = []
        if (settings.azure_speech_key or "").strip():
            tts_providers.append(
                AzureNeuralTTSProvider(
                    api_key=settings.azure_speech_key.strip(),
                    region=settings.azure_speech_region.strip(),
                    voice=settings.azure_tts_voice.strip(),
                    client=http_client,
                    timeout=settings.provider_timeout_seconds,
                )
            )
        tts_providers.append(MockStreamingTTSProvider(name=f"{settings.ai_fallback_provider}-tts"))
        return cls(
            stt_providers=stt_providers,
            llm_providers=llm_providers,
            tts_providers=tts_providers,
        )

    async def transcribe_partial(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        errors: list[str] = []
        for idx, provider in enumerate(self.stt_providers):
            try:
                return await provider.transcribe_partial(audio_bytes, hint=hint)
            except Exception as exc:
                errors.append(f"{provider.name}: {exc}")
                if idx + 1 < len(self.stt_providers):
                    nxt = self.stt_providers[idx + 1]
                    metrics.inc_provider_failover("stt", provider.name, nxt.name)
                    logger.warning("STT failover %s -> %s (%s)", provider.name, nxt.name, exc)
        raise AllProvidersFailedError("stt", errors)

    async def transcribe_final(self, audio_bytes: bytes, *, hint: str | None = None) -> STTResult:
        errors: list[str] = []
        for idx, provider in enumerate(self.stt_providers):
            try:
                return await provider.transcribe_final(audio_bytes, hint=hint)
            except Exception as exc:
                errors.append(f"{provider.name}: {exc}")
                if idx + 1 < len(self.stt_providers):
                    nxt = self.stt_providers[idx + 1]
                    metrics.inc_provider_failover("stt", provider.name, nxt.name)
                    logger.warning("STT final failover %s -> %s (%s)", provider.name, nxt.name, exc)
        raise AllProvidersFailedError("stt", errors)

    async def stream_llm(
        self,
        *,
        system_prompt: str,
        user_text: str,
        history: list[dict[str, str]],
        phase: ExaminerPhase,
        mode: ExamMode,
        hint: str | None = None,
    ) -> tuple[str, list[str]]:
        """Execute streaming LLM with automatic failover; returns (provider_name, chunks)."""
        errors: list[str] = []
        for idx, provider in enumerate(self.llm_providers):
            chunks: list[str] = []
            try:
                async for token in provider.stream_response(
                    system_prompt=system_prompt,
                    user_text=user_text,
                    history=history,
                    phase=phase,
                    mode=mode,
                    hint=hint,
                ):
                    chunks.append(token)
                if not chunks:
                    raise ProviderError("Empty stream from LLM provider")
                return provider.name, chunks
            except Exception as exc:
                errors.append(f"{provider.name}: {exc}")
                if idx + 1 < len(self.llm_providers):
                    nxt = self.llm_providers[idx + 1]
                    metrics.inc_provider_failover("llm", provider.name, nxt.name)
                    logger.warning("LLM failover %s -> %s (%s)", provider.name, nxt.name, exc)
        raise AllProvidersFailedError("llm", errors)

    async def synthesize_sentence_b64(
        self,
        sentence: str,
        *,
        codec: AudioCodec = AudioCodec.OPUS,
    ) -> tuple[str, list[str]]:
        """Synthesize a sentence into base64 audio chunks with automatic failover."""
        errors: list[str] = []
        for idx, provider in enumerate(self.tts_providers):
            b64_chunks: list[str] = []
            try:
                async for frame in provider.synthesize_sentence(sentence, codec=codec):
                    b64_chunks.append(base64.b64encode(frame).decode("ascii"))
                if not b64_chunks:
                    raise ProviderError("Empty audio from TTS provider")
                return provider.name, b64_chunks
            except Exception as exc:
                errors.append(f"{provider.name}: {exc}")
                if idx + 1 < len(self.tts_providers):
                    nxt = self.tts_providers[idx + 1]
                    metrics.inc_provider_failover("tts", provider.name, nxt.name)
                    logger.warning("TTS failover %s -> %s (%s)", provider.name, nxt.name, exc)
        raise AllProvidersFailedError("tts", errors)
