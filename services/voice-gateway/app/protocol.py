from __future__ import annotations

import base64
import time
import uuid
from enum import Enum
from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator


PROTOCOL_VERSION = "v1"


class ExamMode(str, Enum):
    EXAM_SIMULATION = "exam_simulation"
    PRACTICE = "practice"


class CEFRLevel(str, Enum):
    B1 = "B1"
    B2 = "B2"


class AudioCodec(str, Enum):
    OPUS = "opus"
    PCM16 = "pcm16"


class ExaminerPhase(str, Enum):
    INTRO = "intro"
    PREP = "prep"
    ANSWER = "answer"
    QA = "qa"
    WRAP_UP = "wrap_up"
    COMPLETED = "completed"


def _now_ts() -> float:
    return time.time()


def _new_trace_id() -> str:
    return uuid.uuid4().hex


class ProtocolEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Literal["v1"] = PROTOCOL_VERSION
    timestamp: float = Field(default_factory=_now_ts)
    trace_id: str = Field(default_factory=_new_trace_id)


# ---------------------------------------------------------------------------
# Client -> Server Messages
# ---------------------------------------------------------------------------


class SessionStartMessage(ProtocolEnvelope):
    type: Literal["session.start"] = "session.start"
    token: str | None = Field(default=None, description="One-time session auth token")
    resume_token: str | None = Field(default=None, description="30s reconnect resume token")
    task_type_id: str = Field(default="goethe_b1_sprechen_teil1", min_length=1, max_length=128)
    mode: ExamMode = ExamMode.EXAM_SIMULATION
    level: CEFRLevel = CEFRLevel.B1
    audio_codec: AudioCodec = AudioCodec.OPUS
    sample_rate: int = Field(default=16000, ge=8000, le=48000)
    user_id: str | None = Field(default=None, max_length=128)

    @model_validator(mode="after")
    def _validate_auth_or_resume(self) -> "SessionStartMessage":
        if not self.token and not self.resume_token:
            raise ValueError("Either 'token' or 'resume_token' must be provided in session.start")
        return self


class AudioChunkMessage(ProtocolEnvelope):
    type: Literal["audio.chunk"] = "audio.chunk"
    data: str = Field(..., min_length=1, description="Base64-encoded Opus or PCM16 audio frame")
    sequence: int = Field(..., ge=0)
    codec: AudioCodec = AudioCodec.OPUS
    sample_rate: int = Field(default=16000, ge=8000, le=48000)
    duration_ms: int = Field(default=40, ge=10, le=2000)
    is_speech: bool | None = Field(default=None, description="Optional client-side VAD hint")
    end_of_turn: bool = Field(default=False, description="Explicit push-to-talk / endpoint marker")
    transcript_hint: str | None = Field(
        default=None,
        max_length=2000,
        description="Optional dev/test transcript hint when using mock STT",
    )

    @field_validator("data")
    @classmethod
    def _validate_base64(cls, value: str) -> str:
        try:
            base64.b64decode(value, validate=True)
        except Exception as exc:
            raise ValueError("audio.chunk 'data' must be valid base64") from exc
        return value


class TextInputMessage(ProtocolEnvelope):
    type: Literal["text.input"] = "text.input"
    text: str = Field(..., min_length=1, max_length=4000)
    sequence: int = Field(default=0, ge=0)
    request_hint: bool = Field(default=False)
    retry_phase: bool = Field(default=False)


class SessionEndMessage(ProtocolEnvelope):
    type: Literal["session.end"] = "session.end"
    reason: str = Field(default="user_ended", min_length=1, max_length=64)


ClientMessage = Annotated[
    Union[
        SessionStartMessage,
        AudioChunkMessage,
        TextInputMessage,
        SessionEndMessage,
    ],
    Field(discriminator="type"),
]

_CLIENT_MESSAGE_ADAPTER: TypeAdapter[ClientMessage] = TypeAdapter(ClientMessage)


def parse_client_message(payload: dict[str, Any]) -> ClientMessage:
    """Strictly validate and parse an inbound v1 WebSocket JSON payload."""
    return _CLIENT_MESSAGE_ADAPTER.validate_python(payload)


# ---------------------------------------------------------------------------
# Server -> Client Messages
# ---------------------------------------------------------------------------


class SessionReadyMessage(ProtocolEnvelope):
    type: Literal["session.ready"] = "session.ready"
    session_id: str
    resume_token: str
    state: ExaminerPhase
    resumed: bool = False
    mode: ExamMode
    level: CEFRLevel
    task_type_id: str
    phase_remaining_seconds: int
    resume_window_seconds: int = 30
    audio_codec: AudioCodec = AudioCodec.OPUS


class TranscriptPartialMessage(ProtocolEnvelope):
    type: Literal["transcript.partial"] = "transcript.partial"
    session_id: str
    turn_id: str
    text: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


class TranscriptFinalMessage(ProtocolEnvelope):
    type: Literal["transcript.final"] = "transcript.final"
    session_id: str
    turn_id: str
    text: str
    confidence: float = Field(default=0.95, ge=0.0, le=1.0)
    duration_ms: int = Field(default=0, ge=0)


class AgentTextMessage(ProtocolEnvelope):
    type: Literal["agent.text"] = "agent.text"
    session_id: str
    turn_id: str
    text: str
    sentence_index: int = Field(default=0, ge=0)
    is_final: bool = True
    phase: ExaminerPhase
    hint: str | None = None


class AgentAudioMessage(ProtocolEnvelope):
    type: Literal["agent.audio"] = "agent.audio"
    session_id: str
    turn_id: str
    data: str
    codec: AudioCodec = AudioCodec.OPUS
    sequence: int = Field(default=0, ge=0)
    sentence_index: int = Field(default=0, ge=0)
    is_final: bool = True


class SessionStateMessage(ProtocolEnvelope):
    type: Literal["session.state"] = "session.state"
    session_id: str
    phase: ExaminerPhase
    previous_phase: ExaminerPhase | None = None
    remaining_seconds: int = Field(ge=0)
    mode: ExamMode
    barge_in_allowed: bool
    prompt_summary: str


class LatencyMetricsMessage(ProtocolEnvelope):
    type: Literal["latency.metrics"] = "latency.metrics"
    session_id: str
    turn_id: str
    stt_final_ms: float = Field(ge=0.0)
    llm_ttft_ms: float = Field(ge=0.0)
    tts_first_chunk_ms: float = Field(ge=0.0)
    turn_latency_ms: float = Field(ge=0.0)
    slo_target_ms: int = Field(ge=1)
    slo_violated: bool
    provider_used: str
    span_id: str


class SessionEndedMessage(ProtocolEnvelope):
    type: Literal["session.ended"] = "session.ended"
    session_id: str
    reason: str
    final_phase: ExaminerPhase
    total_turns: int = Field(ge=0)
    transcript_uri: str | None = None
    audio_uri: str | None = None
    assessment_job_id: str | None = None
    assessment_status: Literal["queued", "deferred", "skipped"] = "queued"


class ErrorMessage(ProtocolEnvelope):
    type: Literal["error"] = "error"
    code: str
    message: str
    recoverable: bool = True
    details: dict[str, Any] | None = None
