"""Deterministic, realistic German-exam mock providers for local dev, failover, and tests."""

from __future__ import annotations

import json
import re
from collections.abc import AsyncIterator
from typing import Any

from ai_gateway.providers.base import (
    LLMProvider,
    PronunciationProvider,
    STTProvider,
    TTSProvider,
)
from ai_gateway.schemas import (
    OFFICIAL_DISCLAIMER,
    LLMMessage,
    LLMResponse,
    PhonemeIssue,
    PronunciationResult,
    TranscriptWord,
    TTSChunk,
    VerbatimTranscript,
)

_DEFAULT_LEARNER_UTTERANCE = (
    "Ich habe gegangen nach die Schule gestern, ähm, und mein Freund war nicht da "
    "weil er krank ist gewesen. Danach wir haben zusammen Deutsch gelernt für die Prüfung."
)

_HESITATIONS = {"äh", "ähm", "hm", "öh"}
_LEARNER_DATA_RE = re.compile(
    r"<LEARNER_DATA[^>]*>(.*?)</LEARNER_DATA>",
    re.DOTALL | re.IGNORECASE,
)


def _tokenize_with_timestamps(text: str) -> tuple[list[TranscriptWord], float]:
    tokens = [t for t in text.strip().split() if t]
    words: list[TranscriptWord] = []
    cursor = 0.0
    for idx, tok in enumerate(tokens):
        clean = tok.lower().strip(",.?!;:")
        # Insert realistic pause before hesitations or every 8th word
        if clean in _HESITATIONS:
            cursor += 0.55
            duration = 0.35
            conf = 0.72
        elif idx > 0 and idx % 8 == 0:
            cursor += 0.48
            duration = 0.34
            conf = 0.89
        else:
            duration = max(0.18, min(0.55, len(tok) * 0.055))
            conf = 0.94 if clean not in {"gegangen", "die", "gewesen"} else 0.81
        t_start = round(cursor, 2)
        t_end = round(cursor + duration, 2)
        words.append(
            TranscriptWord(word=tok, t_start=t_start, t_end=t_end, confidence=conf)
        )
        cursor = t_end + 0.06
    return words, round(cursor, 2)


class MockSTTProvider(STTProvider):
    """Verbatim learner-speech mock STT preserving grammar errors and timestamps."""

    name = "mock"

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "de",
        preserve_errors: bool = True,
        mime_type: str = "audio/wav",
    ) -> VerbatimTranscript:
        # Allow deterministic test payloads prefixed with MOCK_AUDIO:
        text = _DEFAULT_LEARNER_UTTERANCE
        if audio_bytes.startswith(b"MOCK_AUDIO:"):
            decoded = audio_bytes[len(b"MOCK_AUDIO:") :].decode("utf-8", errors="ignore").strip()
            if decoded:
                text = decoded

        if not preserve_errors:
            # Simulates an auto-correcting standard STT (used in benchmarks to show EPR loss)
            text = (
                text.replace("Ich habe gegangen nach die Schule", "Ich bin in die Schule gegangen")
                .replace("weil er krank ist gewesen", "weil er krank gewesen ist")
                .replace("Danach wir haben", "Danach haben wir")
            )

        words, duration = _tokenize_with_timestamps(text)
        return VerbatimTranscript(
            text=text,
            language=language,
            words=words,
            duration_sec=duration,
            provider=self.name,
            verbatim_mode=preserve_errors,
        )


class MockLLMProvider(LLMProvider):
    """Deterministic German B1/B2 Examiner & Assessor mock provider."""

    name = "mock"

    @staticmethod
    def _extract_learner_text(messages: list[LLMMessage]) -> str:
        combined = "\n".join(m.content for m in messages if m.role == "user")
        match = _LEARNER_DATA_RE.search(combined)
        if match:
            return match.group(1).strip()
        return combined.strip() or _DEFAULT_LEARNER_UTTERANCE

    @staticmethod
    def _pick_quotes(learner_text: str) -> list[tuple[str, float, float]]:
        """Extract real verbatim spans from learner text so evidence validation passes."""
        cleaned = " ".join(learner_text.split())
        if not cleaned:
            cleaned = _DEFAULT_LEARNER_UTTERANCE
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
        if len(sentences) >= 2:
            return [
                (sentences[0][:120], 0.0, 4.2),
                (sentences[1][:120], 4.5, 8.8),
            ]
        words = cleaned.split()
        mid = max(1, len(words) // 2)
        first_span = " ".join(words[:mid])
        second_span = " ".join(words[mid:]) or first_span
        return [
            (first_span[:120], 0.0, 3.5),
            (second_span[:120], 3.8, 7.2),
        ]

    def _build_assessment_json(self, messages: list[LLMMessage]) -> str:
        learner_text = self._extract_learner_text(messages)
        quotes = self._pick_quotes(learner_text)
        q1, s1, e1 = quotes[0]
        q2, s2, e2 = quotes[1]

        # Extract task_id and rubric_version hints if present
        full_prompt = "\n".join(m.content for m in messages)
        task_match = re.search(r"task_id=([A-Za-z0-9_\-]+)", full_prompt)
        rubric_match = re.search(r"rubric_version=([A-Za-z0-9_\-.]+)", full_prompt)
        task_id = task_match.group(1) if task_match else "b1_sprechen_teil1"
        rubric_version = rubric_match.group(1) if rubric_match else "b1_sprechen_v1"

        # Simple deterministic level heuristic based on text length and common B1 error markers
        has_perfekt_error = "habe gegangen" in learner_text.lower()
        base_level = "B1" if len(learner_text.split()) >= 12 else "A2"
        grammar_score = 62.0 if has_perfekt_error else 74.0

        payload: dict[str, Any] = {
            "task_id": task_id,
            "rubric_version": rubric_version,
            "model_version": "mock-assessor-v1",
            "criteria": [
                {
                    "id": "task_completion",
                    "level": base_level,
                    "score": 76.0,
                    "evidence": [{"quote": q1, "t_start": s1, "t_end": e1}],
                    "advice": "Alle Leitpunkte wurden angesprochen; ergänzen Sie noch ein konkretes Beispiel.",
                },
                {
                    "id": "coherence",
                    "level": base_level,
                    "score": 72.0,
                    "evidence": [{"quote": q2, "t_start": s2, "t_end": e2}],
                    "advice": "Nutzen Sie abwechslungsreichere Konnektoren wie 'deshalb' oder 'außerdem'.",
                },
                {
                    "id": "lexical_range",
                    "level": base_level,
                    "score": 70.0,
                    "evidence": [{"quote": q1, "t_start": s1, "t_end": e1}],
                    "advice": "Wortschatz ist für Alltagsthemen passend; verwenden Sie präzisere Verben.",
                },
                {
                    "id": "grammatical_accuracy",
                    "level": "A2" if has_perfekt_error else base_level,
                    "score": grammar_score,
                    "evidence": [{"quote": q1, "t_start": s1, "t_end": e1}],
                    "advice": "Achten Sie auf das Hilfsverb 'sein' bei Bewegungsverben ('bin gegangen') und Nebensatzstellung.",
                },
            ],
            "overall": {
                "level": base_level,
                "confidence": 0.84,
                "confidence_interval": f"{base_level} (stabil)",
            },
            "flags": [],
            "corrected_version": (
                "Gestern bin ich in die Schule gegangen, aber mein Freund war nicht da, "
                "weil er krank gewesen ist. Danach haben wir zusammen Deutsch für die Prüfung gelernt."
            ),
            "next_steps": [
                "Perfekt mit 'sein' vs. 'haben' gezielt üben.",
                "Verbposition nach 'weil' und 'danach' trainieren.",
            ],
            "disclaimer": OFFICIAL_DISCLAIMER,
        }
        return json.dumps(payload, ensure_ascii=False)

    @staticmethod
    def _build_examiner_reply(messages: list[LLMMessage]) -> str:
        system_text = " ".join(m.content for m in messages if m.role == "system")
        is_practice = "mode=practice" in system_text.lower() or "practice mode" in system_text.lower()

        if "STATE=WRAP_UP" in system_text or "WRAP_UP" in system_text:
            return (
                "Vielen Dank für Ihre Antworten. Damit ist dieser Prüfungsteil beendet. "
                "Sie erhalten nun Ihre Auswertung."
            )
        if "STATE=GREETING" in system_text:
            return (
                "Guten Tag! Willkommen zur mündlichen Prüfung Deutsch. "
                "Könnten Sie sich bitte kurz vorstellen und sagen, warum Sie Deutsch lernen?"
            )
        if is_practice:
            return (
                "Gut erklärt! Ein kleiner Tipp: Nach 'weil' steht das Verb am Ende des Satzes. "
                "Möchten Sie noch einen Satz zu Ihrem Alltag hinzufügen?"
            )
        return (
            "Vielen Dank. Könnten Sie noch etwas genauer erklären, "
            "welche Vorteile und Nachteile Sie dabei sehen?"
        )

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
        text = self._build_assessment_json(messages) if json_mode else self._build_examiner_reply(messages)
        in_tokens = sum(max(1, len(m.content.split())) for m in messages)
        out_tokens = max(1, len(text.split()))
        return LLMResponse(
            text=text,
            provider=self.name,
            model=model or "mock-llm-v1",
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            cost_usd=0.0,
            cached=bool(cache_key),
            raw={"mock": True, "temperature": temperature},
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
        reply = self._build_examiner_reply(messages)
        for token in reply.split(" "):
            yield token + " "

    async def assess_audio(
        self,
        audio_bytes: bytes,
        *,
        mime_type: str = "audio/wav",
        prompt: str,
        model: str | None = None,
        temperature: float = 0.1,
    ) -> LLMResponse:
        payload = {
            "audio_second_opinion": True,
            "detected_grammar_issues": ["Perfekt Hilfsverb ('habe gegangen')"],
            "estimated_cefr": "B1",
            "confidence": 0.82,
        }
        text = json.dumps(payload, ensure_ascii=False)
        return LLMResponse(
            text=text,
            provider=self.name,
            model=model or "mock-audio-llm-v1",
            input_tokens=max(1, len(prompt.split())),
            output_tokens=max(1, len(text.split())),
            cost_usd=0.0,
        )


class MockTTSProvider(TTSProvider):
    """Deterministic mock German TTS returning PCM-like chunks."""

    name = "mock"

    async def synthesize(
        self,
        text: str,
        *,
        voice: str = "de-DE-examiner",
        speaking_rate: float = 1.0,
    ) -> AsyncIterator[TTSChunk]:
        encoded = text.encode("utf-8")
        chunk_size = max(16, len(encoded) // 3 or 16)
        chunks = [encoded[i : i + chunk_size] for i in range(0, len(encoded), chunk_size)]
        if not chunks:
            chunks = [b"\x00" * 32]
        for idx, data in enumerate(chunks):
            yield TTSChunk(
                audio_bytes=b"PCM16:" + data,
                sample_rate_hz=24000,
                codec="pcm_s16le",
                sequence=idx,
                is_final=(idx == len(chunks) - 1),
            )


class MockPronunciationProvider(PronunciationProvider):
    """Dedicated beta German pronunciation evaluator mock."""

    name = "mock"

    async def evaluate(
        self,
        audio_bytes: bytes,
        *,
        reference_text: str,
        language: str = "de-DE",
    ) -> PronunciationResult:
        issues: list[PhonemeIssue] = []
        lower = reference_text.lower()
        if "ich" in lower or "nicht" in lower:
            issues.append(
                PhonemeIssue(
                    word="nicht" if "nicht" in lower else "ich",
                    phoneme="/ç/",
                    score=68.0,
                    tip="Ich-Laut weich am vorderen Gaumen sprechen (nicht wie 'sch' oder 'k').",
                )
            )
        if "prüfung" in lower or "für" in lower:
            issues.append(
                PhonemeIssue(
                    word="Prüfung" if "prüfung" in lower else "für",
                    phoneme="/yː/",
                    score=71.0,
                    tip="Lippen beim 'ü' deutlich runden, Zunge bleibt vorne wie beim 'i'.",
                )
            )
        return PronunciationResult(
            provider=self.name,
            overall_score=76.5,
            accuracy_score=74.0,
            fluency_score=79.0,
            prosody_score=76.5,
            phoneme_issues=issues,
            is_beta=True,
        )
