from __future__ import annotations

import base64
import logging
import re
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

import httpx

from app.config import Settings
from app.failover import AllProvidersFailedError, FailoverManager
from app.protocol import (
    AgentAudioMessage,
    AgentTextMessage,
    AudioChunkMessage,
    AudioCodec,
    ErrorMessage,
    ExaminerPhase,
    LatencyMetricsMessage,
    SessionEndedMessage,
    SessionStateMessage,
    TranscriptFinalMessage,
    TranscriptPartialMessage,
)
from app.redis_store import AudioChunkRef, RedisSessionStore, SessionRecord, TranscriptEntry
from app.state_machine import ExaminerStateMachine
from app.telemetry import metrics

logger = logging.getLogger(__name__)

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")

SendCallback = Callable[[dict[str, Any]], Awaitable[None]]


def split_into_sentences(text: str) -> list[str]:
    """Sentence-level splitter for low-latency streaming TTS chunking."""
    cleaned = " ".join(text.split()).strip()
    if not cleaned:
        return []
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(cleaned) if p.strip()]
    return parts or [cleaned]


@dataclass
class VADEndpointDetector:
    """Lightweight VAD & endpointing detector with packet-loss tracking."""

    silence_endpoint_ms: int = 650
    buffer: bytearray = field(default_factory=bytearray)
    total_duration_ms: int = 0
    trailing_silence_ms: int = 0
    has_detected_speech: bool = False
    last_sequence: int = -1
    packet_loss_count: int = 0
    transcript_hint: str | None = None

    def ingest(self, msg: AudioChunkMessage) -> tuple[bytes, bool, bool]:
        """Ingest an audio chunk.

        Returns: (decoded_bytes, is_speech, endpoint_reached)
        """
        if self.last_sequence >= 0 and msg.sequence > self.last_sequence + 1:
            self.packet_loss_count += msg.sequence - self.last_sequence - 1
        self.last_sequence = msg.sequence

        raw = base64.b64decode(msg.data)
        if msg.transcript_hint:
            self.transcript_hint = msg.transcript_hint

        # Determine speech activity: explicit client VAD flag or non-silent payload heuristic
        if msg.is_speech is not None:
            is_speech = msg.is_speech
        else:
            is_speech = any(b != 0 for b in raw[:64])

        self.buffer.extend(raw)
        self.total_duration_ms += msg.duration_ms

        if is_speech:
            self.has_detected_speech = True
            self.trailing_silence_ms = 0
        else:
            self.trailing_silence_ms += msg.duration_ms

        endpoint_reached = msg.end_of_turn or (
            self.has_detected_speech and self.trailing_silence_ms >= self.silence_endpoint_ms
        )
        return raw, is_speech, endpoint_reached

    def flush(self) -> tuple[bytes, int, str | None]:
        audio = bytes(self.buffer)
        duration = self.total_duration_ms
        hint = self.transcript_hint
        self.buffer.clear()
        self.total_duration_ms = 0
        self.trailing_silence_ms = 0
        self.has_detected_speech = False
        self.transcript_hint = None
        return audio, duration, hint


class VoicePipeline:
    """End-to-end streaming voice turn pipeline with OpenTelemetry spans and SLO tracking."""

    def __init__(
        self,
        *,
        settings: Settings,
        store: RedisSessionStore,
        failover: FailoverManager,
        http_client: httpx.AsyncClient,
    ) -> None:
        self.settings = settings
        self.store = store
        self.failover = failover
        self.http_client = http_client

    async def process_audio_chunk(
        self,
        *,
        record: SessionRecord,
        state_machine: ExaminerStateMachine,
        vad: VADEndpointDetector,
        msg: AudioChunkMessage,
        send: SendCallback,
    ) -> None:
        trace_id = msg.trace_id
        raw, is_speech, endpoint_reached = vad.ingest(msg)

        # Record chunk metadata for S3 archival
        storage_key = f"s3://{self.settings.s3_bucket}/{record.session_id}/chunks/{msg.sequence:06d}.{msg.codec.value}"
        record.audio_chunks.append(
            AudioChunkRef(
                sequence=msg.sequence,
                codec=msg.codec,
                byte_length=len(raw),
                duration_ms=msg.duration_ms,
                timestamp=msg.timestamp,
                storage_key=storage_key,
            )
        )

        # Barge-in evaluation when agent is speaking
        state_machine.barge_in.evaluate_user_speech(
            is_speech=is_speech,
            frame_duration_ms=msg.duration_ms,
            phase=state_machine.phase,
            mode=state_machine.mode,
        )

        turn_id = f"turn-{len(record.turns) + 1}"

        # Emit streaming partial transcript while learner is speaking
        if is_speech and not endpoint_reached:
            try:
                partial = await self.failover.transcribe_partial(bytes(vad.buffer), hint=vad.transcript_hint)
                await send(
                    TranscriptPartialMessage(
                        trace_id=trace_id,
                        session_id=record.session_id,
                        turn_id=turn_id,
                        text=partial.text,
                        confidence=partial.confidence,
                    ).model_dump(mode="json")
                )
            except AllProvidersFailedError:
                await self._handle_total_provider_outage(record, trace_id, send)
            return

        if not endpoint_reached:
            return

        audio_bytes, duration_ms, hint = vad.flush()
        await self._execute_turn(
            record=record,
            state_machine=state_machine,
            audio_bytes=audio_bytes,
            audio_duration_ms=duration_ms,
            transcript_hint=hint,
            direct_text=None,
            request_hint=False,
            retry_phase=False,
            trace_id=trace_id,
            send=send,
        )

    async def process_text_turn(
        self,
        *,
        record: SessionRecord,
        state_machine: ExaminerStateMachine,
        text: str,
        request_hint: bool,
        retry_phase: bool,
        trace_id: str,
        send: SendCallback,
    ) -> None:
        await self._execute_turn(
            record=record,
            state_machine=state_machine,
            audio_bytes=b"",
            audio_duration_ms=0,
            transcript_hint=None,
            direct_text=text,
            request_hint=request_hint,
            retry_phase=retry_phase,
            trace_id=trace_id,
            send=send,
        )

    async def _execute_turn(
        self,
        *,
        record: SessionRecord,
        state_machine: ExaminerStateMachine,
        audio_bytes: bytes,
        audio_duration_ms: int,
        transcript_hint: str | None,
        direct_text: str | None,
        request_hint: bool,
        retry_phase: bool,
        trace_id: str,
        send: SendCallback,
    ) -> None:
        turn_id = f"turn-{len(record.turns) + 1}"
        turn_start = time.perf_counter()

        with metrics.span("voice.turn", trace_id=trace_id, session_id=record.session_id, turn_id=turn_id) as turn_span:
            # 1. Streaming STT finalization
            try:
                if direct_text is not None:
                    stt_final_ms = 0.0
                    user_text = direct_text.strip()
                    stt_confidence = 1.0
                else:
                    with metrics.span("voice.stt.final", trace_id=trace_id, parent_span_id=turn_span.span_id) as stt_span:
                        stt_result = await self.failover.transcribe_final(audio_bytes, hint=transcript_hint)
                        stt_final_ms = stt_span.duration_ms
                        user_text = stt_result.text
                        stt_confidence = stt_result.confidence
            except AllProvidersFailedError:
                await self._handle_total_provider_outage(record, trace_id, send)
                return

            await send(
                TranscriptFinalMessage(
                    trace_id=trace_id,
                    session_id=record.session_id,
                    turn_id=turn_id,
                    text=user_text,
                    confidence=stt_confidence,
                    duration_ms=audio_duration_ms,
                ).model_dump(mode="json")
            )

            record.transcript.append(
                TranscriptEntry(
                    turn_id=turn_id,
                    speaker="learner",
                    text=user_text,
                    phase=state_machine.phase.value,
                    duration_ms=audio_duration_ms,
                    confidence=stt_confidence,
                )
            )

            # 2. Deterministic Examiner State Machine transition
            prev_phase, curr_phase, phase_changed, practice_hint = state_machine.on_user_turn(
                user_text,
                request_hint=request_hint,
                retry_phase=retry_phase,
            )
            if phase_changed:
                await send(
                    SessionStateMessage(
                        trace_id=trace_id,
                        session_id=record.session_id,
                        phase=curr_phase,
                        previous_phase=prev_phase,
                        remaining_seconds=state_machine.remaining_seconds(),
                        mode=state_machine.mode,
                        barge_in_allowed=state_machine.barge_in.is_barge_in_allowed(curr_phase, state_machine.mode),
                        prompt_summary=state_machine.prompt_summary(),
                    ).model_dump(mode="json")
                )

            # 3. Streaming Examiner LLM
            history = [
                {"role": "user" if e.speaker == "learner" else "model", "text": e.text}
                for e in record.transcript[:-1]
            ]
            system_prompt = state_machine.build_system_prompt()
            llm_start = time.perf_counter()
            try:
                with metrics.span("voice.llm.stream", trace_id=trace_id, parent_span_id=turn_span.span_id):
                    llm_provider_name, token_chunks = await self.failover.stream_llm(
                        system_prompt=system_prompt,
                        user_text=user_text,
                        history=history,
                        phase=state_machine.phase,
                        mode=state_machine.mode,
                        hint=practice_hint,
                    )
                llm_ttft_ms = round((time.perf_counter() - llm_start) * 1000.0, 2)
            except AllProvidersFailedError:
                await self._handle_total_provider_outage(record, trace_id, send)
                return

            full_agent_text = "".join(token_chunks).strip()
            sentences = split_into_sentences(full_agent_text)

            # 4. Sentence-chunked Streaming TTS + agent.text / agent.audio emission
            state_machine.barge_in.on_agent_speech_start()
            tts_first_chunk_ms: float | None = None
            audio_seq = 0
            try:
                with metrics.span("voice.tts.stream", trace_id=trace_id, parent_span_id=turn_span.span_id):
                    for s_idx, sentence in enumerate(sentences):
                        is_last_sentence = s_idx == len(sentences) - 1
                        await send(
                            AgentTextMessage(
                                trace_id=trace_id,
                                session_id=record.session_id,
                                turn_id=turn_id,
                                text=sentence,
                                sentence_index=s_idx,
                                is_final=is_last_sentence,
                                phase=state_machine.phase,
                                hint=practice_hint if is_last_sentence else None,
                            ).model_dump(mode="json")
                        )

                        tts_call_start = time.perf_counter()
                        _, b64_frames = await self.failover.synthesize_sentence_b64(
                            sentence,
                            codec=record.audio_codec,
                        )
                        if tts_first_chunk_ms is None:
                            tts_first_chunk_ms = round((time.perf_counter() - tts_call_start) * 1000.0, 2)

                        for f_idx, frame_b64 in enumerate(b64_frames):
                            is_final_audio = is_last_sentence and (f_idx == len(b64_frames) - 1)
                            await send(
                                AgentAudioMessage(
                                    trace_id=trace_id,
                                    session_id=record.session_id,
                                    turn_id=turn_id,
                                    data=frame_b64,
                                    codec=record.audio_codec,
                                    sequence=audio_seq,
                                    sentence_index=s_idx,
                                    is_final=is_final_audio,
                                ).model_dump(mode="json")
                            )
                            audio_seq += 1
            except AllProvidersFailedError:
                state_machine.barge_in.on_agent_speech_end()
                await self._handle_total_provider_outage(record, trace_id, send)
                return
            finally:
                state_machine.barge_in.on_agent_speech_end()

            tts_first_ms = tts_first_chunk_ms if tts_first_chunk_ms is not None else 0.0
            turn_latency_ms = round((time.perf_counter() - turn_start) * 1000.0, 2)
            slo_violated = turn_latency_ms > float(self.settings.voice_turn_latency_slo_ms)

            metrics.observe_turn_latency(
                stt_final_ms=stt_final_ms,
                llm_ttft_ms=llm_ttft_ms,
                tts_first_chunk_ms=tts_first_ms,
                turn_latency_ms=turn_latency_ms,
                slo_violated=slo_violated,
            )

            record.transcript.append(
                TranscriptEntry(
                    turn_id=turn_id,
                    speaker="examiner",
                    text=full_agent_text,
                    phase=state_machine.phase.value,
                )
            )
            record.turns.append(
                {
                    "turn_id": turn_id,
                    "phase": state_machine.phase.value,
                    "user_text": user_text,
                    "agent_text": full_agent_text,
                    "provider": llm_provider_name,
                    "turn_latency_ms": turn_latency_ms,
                    "slo_violated": slo_violated,
                    "timestamp": time.time(),
                }
            )
            latency_payload = LatencyMetricsMessage(
                trace_id=trace_id,
                session_id=record.session_id,
                turn_id=turn_id,
                stt_final_ms=stt_final_ms,
                llm_ttft_ms=llm_ttft_ms,
                tts_first_chunk_ms=tts_first_ms,
                turn_latency_ms=turn_latency_ms,
                slo_target_ms=self.settings.voice_turn_latency_slo_ms,
                slo_violated=slo_violated,
                provider_used=llm_provider_name,
                span_id=turn_span.span_id,
            )
            record.latency_history.append(latency_payload.model_dump(mode="json"))
            record.state_machine = state_machine.to_dict()
            await self.store.save_session(record)

            await send(latency_payload.model_dump(mode="json"))

    async def _handle_total_provider_outage(
        self,
        record: SessionRecord,
        trace_id: str,
        send: SendCallback,
    ) -> None:
        await self.store.mark_saved_continue_later(record)
        await send(
            ErrorMessage(
                trace_id=trace_id,
                code="session_saved_continue_later",
                message=(
                    "AI voice providers are temporarily unavailable. "
                    "Your session progress has been safely saved and you can continue later."
                ),
                recoverable=True,
                details={
                    "session_id": record.session_id,
                    "resume_token": record.resume_token,
                    "saved_turns": len(record.turns),
                },
            ).model_dump(mode="json")
        )

    async def finalize_session(
        self,
        *,
        record: SessionRecord,
        state_machine: ExaminerStateMachine,
        reason: str,
        trace_id: str,
    ) -> SessionEndedMessage:
        """Persist transcript + audio metadata and trigger async assessment handoff."""
        record.status = "completed"
        record.state_machine = state_machine.to_dict()
        transcript_uri = f"s3://{self.settings.s3_bucket}/{record.session_id}/transcript.json"
        audio_uri = f"s3://{self.settings.s3_bucket}/{record.session_id}/audio_manifest.json"
        record.transcript_uri = transcript_uri
        record.audio_uri = audio_uri

        assessment_job_id = f"assess-{uuid.uuid4().hex[:12]}"
        assessment_status = "queued"

        handoff_payload = {
            "job_id": assessment_job_id,
            "session_id": record.session_id,
            "user_id": record.user_id,
            "task_type_id": record.task_type_id,
            "mode": record.mode.value,
            "level": record.level.value,
            "final_phase": state_machine.phase.value,
            "transcript_uri": transcript_uri,
            "audio_uri": audio_uri,
            "transcript": [entry.model_dump(mode="json") for entry in record.transcript],
            "audio_chunk_count": len(record.audio_chunks),
        }

        if self.settings.core_api_url:
            try:
                resp = await self.http_client.post(
                    f"{self.settings.core_api_url.rstrip('/')}/v1/assessments/enqueue",
                    json=handoff_payload,
                    timeout=2.0,
                )
                if resp.status_code >= 400:
                    assessment_status = "deferred"
            except Exception as exc:
                logger.info("Core API assessment handoff deferred (%s); session archived cleanly", exc)
                assessment_status = "deferred"

        record.assessment_job_id = assessment_job_id
        await self.store.save_session(record)
        await self.store.clear_resume_token(record.resume_token)
        metrics.inc_session_ended(reason)

        return SessionEndedMessage(
            trace_id=trace_id,
            session_id=record.session_id,
            reason=reason,
            final_phase=state_machine.phase,
            total_turns=len(record.turns),
            transcript_uri=transcript_uri,
            audio_uri=audio_uri,
            assessment_job_id=assessment_job_id,
            assessment_status=assessment_status,
        )
