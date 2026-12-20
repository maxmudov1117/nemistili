"""Practice module REST API routes (/v1/practice)."""

from __future__ import annotations

import uuid

import httpx
from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import decode_token
from app.modules.assessment.service import AssessmentService
from app.modules.billing.service import BillingService
from app.modules.identity.dependencies import get_current_user, require_parental_consent_cleared
from app.modules.identity.models import User
from app.modules.identity.schemas import VoiceTokenResponse
from app.modules.learning_plan.service import LearningPlanService
from app.modules.practice.daily_speaking_service import DailySpeakingService
from app.modules.practice.live_ai import (
    evaluate_schreiben_live,
    evaluate_sprechen_live,
    get_live_attempt_result,
    reply_sprechen_live,
)
from app.modules.practice.placement_service import AdaptivePlacementService
from app.modules.practice.schemas import (
    AttemptOut,
    AutoGradeSubmitRequest,
    DailyCompleteRequest,
    DailyPersonasOverviewOut,
    DailySessionCreateRequest,
    DailySessionStateOut,
    DailyTurnSubmitRequest,
    PlacementAudioPlayRequest,
    PlacementAudioPlayResponse,
    PlacementHistoryItemOut,
    PlacementResultResponse,
    PlacementSectionSubmitRequest,
    PlacementSessionCreateRequest,
    PlacementSessionStateOut,
    PlacementSprechenReplyRequest,
    PlacementSprechenReplyResponse,
    PlacementStartRequest,
    PlacementStartResponse,
    SpeakingSubmitRequest,
    StartAttemptRequest,
    WritingSubmitRequest,
)
from app.modules.practice.service import PracticeService
from app.modules.practice.tts_helper import synthesize_cached_german_tts

router = APIRouter(prefix="/practice", tags=["Practice & Placement"])
attempts_router = APIRouter(tags=["Practice & Placement"])


class LiveSchreibenEvaluateRequest(BaseModel):
    prompt_id: str = Field(default="b1-email-1", max_length=128)
    prompt_text: str = Field(default="", max_length=5000)
    text: str = Field(..., min_length=1, max_length=15000)
    level: str = Field(default="B1", max_length=8)
    locale: str = Field(default="uz", max_length=16)


class SprechenHistoryTurn(BaseModel):
    role: str = Field(..., max_length=32)
    text: str = Field(..., max_length=5000)


class LiveSprechenReplyRequest(BaseModel):
    level: str = Field(default="B1", max_length=8)
    mode: str = Field(default="practice", max_length=32)
    phase: str = Field(default="teil_1", max_length=32)
    history: list[SprechenHistoryTurn] = Field(default_factory=list)
    user_text: str = Field(..., min_length=1, max_length=5000)
    locale: str = Field(default="uz", max_length=16)


class SprechenTranscriptTurn(BaseModel):
    speaker: str = Field(..., max_length=32)
    text: str = Field(..., max_length=5000)
    timestamp_sec: float = Field(default=0.0, ge=0.0)


class LiveSprechenEvaluateRequest(BaseModel):
    level: str = Field(default="B1", max_length=8)
    transcript: list[SprechenTranscriptTurn] = Field(..., min_length=1)
    locale: str = Field(default="uz", max_length=16)


@router.post("/attempts", response_model=AttemptOut, status_code=201)
async def start_attempt(
    body: StartAttemptRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    attempt = await svc.start_attempt(user_id=user.id, task_id=body.task_id, mode=body.mode)
    return AttemptOut.model_validate(attempt)


@router.get("/attempts", response_model=list[AttemptOut])
async def list_my_attempts(
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    attempts = await svc.list_user_attempts(user.id)
    return [AttemptOut.model_validate(a) for a in attempts]


@router.post("/attempts/{attempt_id}/submit-objective", response_model=AttemptOut)
async def submit_objective(
    attempt_id: uuid.UUID,
    body: AutoGradeSubmitRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    attempt = await svc.submit_objective_attempt(user.id, attempt_id, body.answers)

    # Update learner skill states via LearningPlanService interface
    if attempt.grading_detail_json:
        lp_svc = LearningPlanService(db)
        await lp_svc.record_skill_signals(
            user_id=user.id,
            weak_skills=attempt.grading_detail_json.get("weak_skills", []),
            score_percent=float(attempt.grading_detail_json.get("percent", 0.0)),
        )
    return AttemptOut.model_validate(attempt)


@router.post("/attempts/{attempt_id}/submit-writing", response_model=AttemptOut)
async def submit_writing(
    attempt_id: uuid.UUID,
    body: WritingSubmitRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    practice_svc = PracticeService(db)
    attempt, resp = await practice_svc.submit_writing_attempt(user.id, attempt_id, body.text_content)

    # Score via AssessmentService interface
    assessment_svc = AssessmentService(db)
    await assessment_svc.evaluate_writing_or_speaking(
        attempt_id=attempt.id,
        user_id=user.id,
        module_code=attempt.module_code,
        content_text=resp.text_content or "",
    )
    return AttemptOut.model_validate(attempt)


@router.post("/attempts/{attempt_id}/submit-speaking", response_model=AttemptOut)
async def submit_speaking(
    attempt_id: uuid.UUID,
    body: SpeakingSubmitRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    practice_svc = PracticeService(db)
    attempt, resp = await practice_svc.submit_speaking_attempt(
        user_id=user.id,
        attempt_id=attempt_id,
        audio_ref=body.audio_ref,
        transcript=body.transcript,
        word_timestamps=body.word_timestamps,
    )

    assessment_svc = AssessmentService(db)
    await assessment_svc.evaluate_writing_or_speaking(
        attempt_id=attempt.id,
        user_id=user.id,
        module_code=attempt.module_code,
        content_text=resp.transcript or "",
    )
    return AttemptOut.model_validate(attempt)


@router.post("/attempts/{attempt_id}/voice-token", response_model=VoiceTokenResponse)
async def issue_voice_token(
    attempt_id: uuid.UUID,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    return await svc.issue_voice_token(user.id, attempt_id)


@router.post("/placement/start", response_model=PlacementStartResponse, status_code=201)
async def start_placement(
    body: PlacementStartRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    return await svc.start_placement_test(user.id, body.target_cefr)


@router.get("/placement/result", response_model=PlacementResultResponse)
async def get_placement_result(
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    return await svc.evaluate_placement_summary(user.id)


# ── Adaptive 5-Skill Placement Diagnostic (ADR-001) ──────────────────────────


@router.post("/placement/sessions", response_model=PlacementSessionStateOut, status_code=201)
async def create_adaptive_placement_session(
    body: PlacementSessionCreateRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.create_session(
        user,
        self_reported_goal=body.self_reported_goal,
        force_new=body.force_new,
    )


@router.get("/placement/sessions/latest", response_model=PlacementSessionStateOut)
async def get_latest_adaptive_placement_session(
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.get_latest_session_state(user)


@router.get("/placement/sessions/{session_id}", response_model=PlacementSessionStateOut)
async def get_adaptive_placement_session(
    session_id: uuid.UUID,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.get_session_state(user, session_id)


@router.post(
    "/placement/sessions/{session_id}/sections/{section_code}",
    response_model=PlacementSessionStateOut,
)
async def submit_adaptive_placement_section(
    session_id: uuid.UUID,
    section_code: str,
    body: PlacementSectionSubmitRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.submit_section(user, session_id, section_code, body)


@router.post(
    "/placement/sessions/{session_id}/audio-play",
    response_model=PlacementAudioPlayResponse,
)
async def record_adaptive_placement_audio_play(
    session_id: uuid.UUID,
    body: PlacementAudioPlayRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.record_audio_play(user, session_id, body.track_id)


@router.get("/placement/sessions/{session_id}/tracks/{track_id}/audio")
async def stream_adaptive_placement_track_audio(
    session_id: uuid.UUID,
    track_id: str,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    audio_bytes, cache_status, provider_name = await svc.get_track_audio_bytes(user, session_id, track_id)
    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "private, no-store",
            "X-TTS-Cache": cache_status,
            "X-TTS-Provider": provider_name,
        },
    )


@router.post(
    "/placement/sessions/{session_id}/sprechen-reply",
    response_model=PlacementSprechenReplyResponse,
)
async def reply_adaptive_placement_sprechen(
    session_id: uuid.UUID,
    body: PlacementSprechenReplyRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.reply_placement_sprechen(
        user,
        session_id,
        history=body.history,
        user_text=body.user_text,
        locale=body.locale,
    )


@router.get("/placement/history", response_model=list[PlacementHistoryItemOut])
async def list_adaptive_placement_history(
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = AdaptivePlacementService(db)
    return await svc.list_history(user)


# ── Daily Sprechen ("Gaplashish") Endpoints (ADR-002) ────────────────────────


@router.get("/daily-speaking/personas", response_model=DailyPersonasOverviewOut)
async def list_daily_speaking_personas(
    locale: str = Query(default="uz", max_length=16),
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = DailySpeakingService(db)
    return await svc.list_personas_overview(user, locale=locale)


@router.post("/daily-speaking/sessions", response_model=DailySessionStateOut, status_code=201)
async def create_daily_speaking_session(
    body: DailySessionCreateRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = DailySpeakingService(db)
    return await svc.start_session(
        user,
        persona_id=body.persona_id,
        mission_id=body.mission_id,
        dialogue_mode=body.dialogue_mode,
        learner_level=body.learner_level,
        voice_gender=body.voice_gender,
        force_new=body.force_new,
        locale=body.locale,
    )


@router.get("/daily-speaking/sessions/{session_id}", response_model=DailySessionStateOut)
async def get_daily_speaking_session(
    session_id: uuid.UUID,
    locale: str = Query(default="uz", max_length=16),
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = DailySpeakingService(db)
    return await svc.get_session_state(user, session_id, locale=locale)


@router.post("/daily-speaking/sessions/{session_id}/turn", response_model=DailySessionStateOut)
async def submit_daily_speaking_turn(
    session_id: uuid.UUID,
    body: DailyTurnSubmitRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = DailySpeakingService(db)
    return await svc.submit_turn(
        user,
        session_id,
        learner_text=body.learner_text,
        duration_sec=body.duration_sec,
        locale=body.locale,
    )


@router.post("/daily-speaking/sessions/{session_id}/complete", response_model=DailySessionStateOut)
async def complete_daily_speaking_session(
    session_id: uuid.UUID,
    body: DailyCompleteRequest,
    user: User = Depends(require_parental_consent_cleared),
    db: AsyncSession = Depends(get_db),
):
    svc = DailySpeakingService(db)
    return await svc.complete_session(
        user,
        session_id,
        duration_sec=body.duration_sec,
        locale=body.locale,
    )


@router.get("/dashboard")
async def get_learner_dashboard(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = PracticeService(db)
    return await svc.get_learner_dashboard(user)


# ── Real Live Gemini Schreiben / Sprechen Endpoints (Auth + Guest Trial) ─────


async def _resolve_optional_caller(
    authorization: str | None,
    db: AsyncSession,
) -> tuple[uuid.UUID | None, bool]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None, False
    token = authorization[7:].strip()
    if not token:
        return None, False
    try:
        payload = decode_token(token, expected_type="access")
        uid = uuid.UUID(payload["sub"])
        is_prem = await BillingService(db).is_user_premium(uid)
        return uid, is_prem
    except Exception:
        return None, False


@router.post("/schreiben/evaluate")
async def evaluate_schreiben_endpoint(
    body: LiveSchreibenEvaluateRequest,
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    uid, is_prem = await _resolve_optional_caller(authorization, db)
    return await evaluate_schreiben_live(
        db,
        prompt_id=body.prompt_id,
        prompt_text=body.prompt_text,
        text=body.text,
        level=body.level,
        locale=body.locale,
        user_id=uid,
        is_premium=is_prem,
    )


@router.post("/sprechen/reply")
async def reply_sprechen_endpoint(
    body: LiveSprechenReplyRequest,
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    uid, is_prem = await _resolve_optional_caller(authorization, db)
    return await reply_sprechen_live(
        level=body.level,
        mode=body.mode,
        phase=body.phase,
        history=[t.model_dump() for t in body.history],
        user_text=body.user_text,
        locale=body.locale,
        db=db,
        user_id=uid,
        is_premium=is_prem,
    )


@router.post("/sprechen/evaluate")
async def evaluate_sprechen_endpoint(
    body: LiveSprechenEvaluateRequest,
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    uid, is_prem = await _resolve_optional_caller(authorization, db)
    return await evaluate_sprechen_live(
        db,
        level=body.level,
        transcript=[t.model_dump() for t in body.transcript],
        locale=body.locale,
        user_id=uid,
        is_premium=is_prem,
    )


@router.get("/tts")
async def get_german_tts(
    text: str = Query(..., min_length=1, max_length=600),
    tl: str = Query(default="de"),
):
    """Stream native German pronunciation audio (MP3) with S3/MinIO caching and Azure Neural TTS."""
    locale_norm = (tl or "de").strip().lower()
    if locale_norm not in {"de", "de-de"}:
        raise AppError(
            code="UNSUPPORTED_TTS_LOCALE",
            message="Faqat nemis tili (de / de-DE) audio sintezi qo'llab-quvvatlanadi.",
            status_code=400,
        )

    audio_bytes, cache_status, provider_name = await synthesize_cached_german_tts(
        text, async_client_cls=httpx.AsyncClient
    )
    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "public, max-age=86400",
            "X-TTS-Cache": cache_status,
            "X-TTS-Provider": provider_name,
        },
    )


@attempts_router.get("/attempts/{attempt_id}")
async def get_live_attempt_by_id(
    attempt_id: str,
    db: AsyncSession = Depends(get_db),
):
    result = await get_live_attempt_result(db, attempt_id)
    if result is None:
        raise AppError(
            code="ATTEMPT_NOT_FOUND",
            message=f"Attempt result '{attempt_id}' not found.",
            status_code=404,
        )
    return result
