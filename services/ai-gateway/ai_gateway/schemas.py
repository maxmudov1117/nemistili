"""Strict Pydantic v2 schemas for AI Gateway, STT, and Assessment Pipeline."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CEFRLevel = Literal["A1", "A2", "B1", "B2", "C1"]

CEFR_TO_INT: dict[str, int] = {
    "A1": 1,
    "A2": 2,
    "B1": 3,
    "B2": 4,
    "C1": 5,
}
INT_TO_CEFR: dict[int, CEFRLevel] = {
    1: "A1",
    2: "A2",
    3: "B1",
    4: "B2",
    5: "C1",
}

OFFICIAL_DISCLAIMER = "Taxminiy baho, rasmiy natija emas"


class AIRequestLog(BaseModel):
    """Per-request telemetry record required by TZ 4.1."""

    model_config = ConfigDict(extra="forbid")

    provider: str = Field(..., min_length=1)
    model: str = Field(..., min_length=1)
    prompt_version: str = Field(default="v1", min_length=1)
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    latency_ms: float = Field(..., ge=0.0)
    cost_usd: float = Field(default=0.0, ge=0.0)
    error_code: str | None = Field(default=None)
    trace_id: str = Field(..., min_length=1)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TranscriptWord(BaseModel):
    """Word-level verbatim STT token with timing and confidence."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(..., min_length=1)
    t_start: float = Field(..., ge=0.0)
    t_end: float = Field(..., ge=0.0)
    confidence: float = Field(..., ge=0.0, le=1.0)

    @model_validator(mode="after")
    def _validate_timestamps(self) -> TranscriptWord:
        if self.t_end < self.t_start:
            raise ValueError("t_end must be >= t_start")
        return self


class VerbatimTranscript(BaseModel):
    """Learner-speech verbatim transcript preserving authentic errors."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., min_length=1)
    language: str = Field(default="de")
    words: list[TranscriptWord] = Field(default_factory=list)
    duration_sec: float = Field(default=0.0, ge=0.0)
    provider: str = Field(default="mock")
    verbatim_mode: bool = Field(default=True)


class ProsodyFeatures(BaseModel):
    """Acoustic/prosodic timing metrics extracted from learner speech."""

    model_config = ConfigDict(extra="forbid")

    speech_rate_wpm: float = Field(..., ge=0.0)
    pause_count: int = Field(..., ge=0)
    avg_pause_sec: float = Field(..., ge=0.0)
    hesitation_count: int = Field(..., ge=0)


class PhonemeIssue(BaseModel):
    """Specific German phoneme pronunciation issue."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(..., min_length=1)
    phoneme: str = Field(..., min_length=1)
    score: float = Field(..., ge=0.0, le=100.0)
    tip: str = Field(default="")


class PronunciationResult(BaseModel):
    """Dedicated German pronunciation provider output (never conflated with LLM text score)."""

    model_config = ConfigDict(extra="forbid")

    provider: str = Field(..., min_length=1)
    overall_score: float = Field(..., ge=0.0, le=100.0)
    accuracy_score: float = Field(..., ge=0.0, le=100.0)
    fluency_score: float = Field(..., ge=0.0, le=100.0)
    prosody_score: float = Field(..., ge=0.0, le=100.0)
    phoneme_issues: list[PhonemeIssue] = Field(default_factory=list)
    is_beta: bool = Field(default=True)


class EvidenceItem(BaseModel):
    """Mandatory verbatim transcript quote & timestamp anchor for a criterion score."""

    model_config = ConfigDict(extra="forbid")

    quote: str = Field(..., min_length=1)
    t_start: float = Field(..., ge=0.0)
    t_end: float = Field(..., ge=0.0)

    @field_validator("quote")
    @classmethod
    def _strip_and_check_quote(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("evidence quote must not be empty")
        return cleaned

    @model_validator(mode="after")
    def _validate_range(self) -> EvidenceItem:
        if self.t_end < self.t_start:
            raise ValueError("evidence t_end must be >= t_start")
        return self


class CriterionScore(BaseModel):
    """Per-criterion CEFR score with mandatory non-empty transcript evidence."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1)
    level: CEFRLevel
    score: float = Field(..., ge=0.0, le=100.0)
    evidence: list[EvidenceItem]
    advice: str = Field(..., min_length=1)

    @field_validator("evidence")
    @classmethod
    def _require_non_empty_evidence(cls, value: list[EvidenceItem]) -> list[EvidenceItem]:
        if not value:
            raise ValueError("CriterionScore.evidence must contain at least one EvidenceItem")
        return value


class OverallAssessment(BaseModel):
    """Estimated CEFR band and confidence interval."""

    model_config = ConfigDict(extra="forbid")

    level: CEFRLevel
    confidence: float = Field(..., ge=0.0, le=1.0)
    confidence_interval: str = Field(default="")


class AssessmentResult(BaseModel):
    """Final validated CEFR assessment payload (TZ 4.4)."""

    model_config = ConfigDict(extra="forbid")

    task_id: str = Field(..., min_length=1)
    rubric_version: str = Field(..., min_length=1)
    model_version: str = Field(..., min_length=1)
    criteria: list[CriterionScore] = Field(..., min_length=1)
    overall: OverallAssessment
    flags: list[str] = Field(default_factory=list)
    corrected_version: str = Field(..., min_length=1)
    next_steps: list[str] = Field(default_factory=list)
    disclaimer: str = Field(default=OFFICIAL_DISCLAIMER)
    prosody: ProsodyFeatures | None = Field(default=None)
    pronunciation: PronunciationResult | None = Field(default=None)
    needs_human_review: bool = Field(default=False)
    pass_disagreement: float = Field(default=0.0, ge=0.0)


class LLMMessage(BaseModel):
    """Chat message passed to LLM providers."""

    model_config = ConfigDict(extra="forbid")

    role: Literal["system", "user", "assistant"]
    content: str = Field(..., min_length=1)


class LLMResponse(BaseModel):
    """Unified LLM generation result."""

    model_config = ConfigDict(extra="forbid")

    text: str
    provider: str
    model: str
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    cost_usd: float = Field(default=0.0, ge=0.0)
    cached: bool = Field(default=False)
    raw: dict[str, Any] = Field(default_factory=dict)


class TTSChunk(BaseModel):
    """Streamed synthesized audio chunk."""

    model_config = ConfigDict(extra="forbid")

    audio_bytes: bytes
    sample_rate_hz: int = Field(default=24000, gt=0)
    codec: str = Field(default="pcm_s16le")
    sequence: int = Field(..., ge=0)
    is_final: bool = Field(default=False)


class BudgetStatus(BaseModel):
    """Per-session AI cost & usage status."""

    model_config = ConfigDict(extra="forbid")

    session_id: str
    spent_usd: float = Field(default=0.0, ge=0.0)
    budget_usd: float = Field(..., gt=0.0)
    total_tokens: int = Field(default=0, ge=0)
    max_tokens: int = Field(..., gt=0)
    audio_seconds: float = Field(default=0.0, ge=0.0)
    max_audio_seconds: float = Field(..., gt=0.0)
    soft_wrap_up: bool = Field(default=False)
    hard_limit_reached: bool = Field(default=False)
