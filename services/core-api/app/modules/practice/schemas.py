"""Pydantic schemas for Practice module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class StartAttemptRequest(BaseModel):
    task_id: uuid.UUID
    mode: str = Field(default="practice", pattern=r"^(practice|mock_exam|placement)$")


class AttemptOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    task_id: uuid.UUID
    task_version_id: uuid.UUID
    exam_profile_version_id: uuid.UUID | None
    module_code: str
    mode: str
    status: str
    started_at: datetime
    submitted_at: datetime | None
    auto_score: float | None
    max_score: float | None
    grading_detail_json: dict[str, Any] | None = None
    disclaimer_uz: str = "Taxminiy baho, rasmiy imtihon natijasi emas."

    model_config = {"from_attributes": True}


class AutoGradeSubmitRequest(BaseModel):
    answers: dict[str, Any] = Field(
        ...,
        description="Map of question_id -> user answer (string, boolean, or dict for matching).",
    )


class WritingSubmitRequest(BaseModel):
    text_content: str = Field(..., min_length=10, max_length=15000)


class SpeakingSubmitRequest(BaseModel):
    audio_ref: str = Field(..., min_length=3, max_length=512)
    transcript: str = Field(..., min_length=5, max_length=20000)
    word_timestamps: list[dict[str, Any]] = Field(default_factory=list)


class PlacementStartRequest(BaseModel):
    target_cefr: str = Field(default="B1", pattern=r"^(A1|A2|B1|B2|C1)$")


class PlacementTaskItem(BaseModel):
    attempt_id: uuid.UUID
    task_id: uuid.UUID
    module_code: str
    title: str
    prompt_json: dict[str, Any]


class PlacementStartResponse(BaseModel):
    target_cefr: str
    tasks: list[PlacementTaskItem]


class PlacementResultResponse(BaseModel):
    estimated_cefr: str
    lesen_hoeren_percent: float
    sprechen_included: bool
    recommended_focus_skills: list[str]
    disclaimer_uz: str = "Taxminiy baho, rasmiy imtihon natijasi emas."


# ── Adaptive 5-Skill Placement Diagnostic (ADR-001) ──────────────────────────


class PlacementSessionCreateRequest(BaseModel):
    self_reported_goal: Literal["A2", "B1", "B2", "unknown"] = "unknown"
    force_new: bool = False


class PlacementSectionSubmitRequest(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    text_content: str = Field(default="", max_length=15000)
    part_a_transcript: str = Field(default="", max_length=10000)
    dialogue_turns: list[dict[str, Any]] = Field(default_factory=list)
    input_mode: Literal["voice", "text_fallback"] = "voice"
    audio_duration_sec: int = Field(default=0, ge=0, le=3600)
    audio_ref: str | None = Field(default=None, max_length=512)
    time_spent_ms: int = Field(default=0, ge=0, le=7_200_000)
    tab_switches: int = Field(default=0, ge=0, le=1000)
    locale: str = Field(default="uz", max_length=16)


class PlacementAudioPlayRequest(BaseModel):
    track_id: str = Field(..., min_length=3, max_length=64)


class PlacementAudioPlayResponse(BaseModel):
    track_id: str
    replays_used: int
    max_replays: int
    replays_remaining: int


class PlacementSprechenReplyRequest(BaseModel):
    history: list[dict[str, str]] = Field(default_factory=list)
    user_text: str = Field(..., min_length=1, max_length=3000)
    locale: str = Field(default="uz", max_length=16)


class PlacementSprechenReplyResponse(BaseModel):
    examiner_reply: str
    turn_index: int
    is_final_turn: bool


class PlacementSectionScoreOut(BaseModel):
    section_code: str
    score_percent: float
    earned_points: float
    max_points: float
    cefr_band: str
    insufficient_evidence: bool = False
    input_mode: str | None = None
    time_spent_ms: int = 0


class PlacementDualGateOut(BaseModel):
    written_gate_pct: float
    written_points_225: float
    written_pass_threshold_225: float = 135.0
    written_passed: bool
    oral_gate_pct: float
    oral_points_75: float
    oral_pass_threshold_75: float = 45.0
    oral_passed: bool
    total_points_300: float
    overall_pct: float
    dual_gate_passed: bool
    gate_mismatch: bool


class PlacementDiagnosticResultOut(BaseModel):
    estimated_cefr: str
    adaptive_tier: str
    confidence_margin: int
    overall_percent: float
    dual_gate: PlacementDualGateOut
    sections: list[PlacementSectionScoreOut]
    weak_skills: list[str]
    item_reviews: list[dict[str, Any]] = Field(default_factory=list)
    productive_reviews: dict[str, Any] = Field(default_factory=dict)
    disclaimer_uz: str = "Taxminiy baho — rasmiy imtihon natijasi emas."
    disclaimer_de: str = "Unverbindliche Einschätzung — kein offizielles Prüfungsergebnis."


class PlacementSessionStateOut(BaseModel):
    session_id: uuid.UUID
    variant_code: str
    self_reported_goal: str
    stage1_cefr: str
    adaptive_tier: str | None = None
    current_section: str
    status: str
    started_at: datetime
    completed_at: datetime | None = None
    replays_used: dict[str, int] = Field(default_factory=dict)
    scores: dict[str, Any] = Field(default_factory=dict)
    stage1: dict[str, Any] = Field(default_factory=dict)
    stage2: dict[str, Any] | None = None
    result: PlacementDiagnosticResultOut | None = None
    disclaimer_uz: str = "Taxminiy baho — rasmiy imtihon natijasi emas."


class PlacementHistoryItemOut(BaseModel):
    session_id: uuid.UUID
    variant_code: str
    adaptive_tier: str | None = None
    estimated_cefr: str | None = None
    overall_percent: float = 0.0
    dual_gate_passed: bool = False
    completed_at: datetime | None = None
    weak_skills: list[str] = Field(default_factory=list)


# ── Daily Sprechen ("Gaplashish") Schemas (ADR-002) ──────────────────────────


class RedemittelItemOut(BaseModel):
    de: str
    translation: str


class VocabBoosterItemOut(BaseModel):
    word: str
    translation: str


class PersonaMissionOut(BaseModel):
    id: str
    title: str
    scenario: str
    goals: list[str]


class PersonaOut(BaseModel):
    id: str
    name: str
    avatar_key: str
    cefr_badge: str
    target_cefr: str
    tts_rate: float
    role: str
    tagline: str
    theme_color: str = "#D9381E"
    tint_color: str = "#FFF5F2"
    mood_kicker: str = ""
    feature_badge: str = ""
    default_voice: str = "male"
    default_emotion: str = "happy"
    missions: list[PersonaMissionOut]


class DailyPersonasOverviewOut(BaseModel):
    personas: list[PersonaOut]
    sessions_today: int
    xp_today: int
    free_daily_limit: int
    is_premium: bool


class DailySessionCreateRequest(BaseModel):
    persona_id: str = Field(..., min_length=2, max_length=64)
    mission_id: str | None = Field(default=None, max_length=64)
    dialogue_mode: str = Field(default="mission", max_length=32)
    focus_topic: str | None = Field(
        default=None, max_length=32, description="Practice topic code; makes it a grammar_topic conversation."
    )
    learner_level: str = Field(default="B1", max_length=8)
    voice_gender: str = Field(default="male", max_length=16)
    force_new: bool = False
    locale: str = Field(default="uz", max_length=16)


class DailyMicroFeedbackOut(BaseModel):
    is_natural: bool
    original_de: str
    corrected_de: str
    b2_upgrade_de: str | None = None
    explanation: str
    issue_tag: str | None = None


class DailyTurnOut(BaseModel):
    turn_index: int
    learner_text_de: str
    persona_reaction_local: str = ""
    persona_reply_de: str
    persona_reply_translation: str = ""
    emotion: str = "happy"
    used_vocab_words: list[str] = Field(default_factory=list)
    micro_feedback: DailyMicroFeedbackOut
    xp_delta: int


class DailyTurnSubmitRequest(BaseModel):
    learner_text: str = Field(..., min_length=1, max_length=2000)
    duration_sec: int = Field(default=0, ge=0, le=3600)
    locale: str = Field(default="uz", max_length=16)


class DailyCompleteRequest(BaseModel):
    duration_sec: int = Field(default=0, ge=0, le=3600)
    locale: str = Field(default="uz", max_length=16)


class DailySavedPhraseOut(BaseModel):
    original_de: str
    natural_de: str
    note: str


class DailySessionSummaryOut(BaseModel):
    xp_total: int
    turns_completed: int
    goals_completed_count: int
    goals_total: int
    accuracy_estimate_pct: float
    estimated_band: str
    streak_days: int
    saved_phrases: list[DailySavedPhraseOut]
    coach_summary: str
    disclaimer_uz: str = "Taxminiy baho — rasmiy imtihon natijasi emas."


class DailySessionStateOut(BaseModel):
    session_id: uuid.UUID
    persona: PersonaOut
    mission: PersonaMissionOut
    dialogue_mode: str = "mission"
    focus_topic: str | None = None
    learner_level: str = "B1"
    target_reply_level: str = "B2"
    voice_gender: str = "male"
    status: str
    turn_count: int
    max_turns: int
    completed_goals: list[int]
    used_vocab_words: list[str] = Field(default_factory=list)
    xp_earned: int
    opening_intro_local: str = ""
    opening_de: str
    opening_de_translation: str = ""
    opening_hint: str
    turns: list[DailyTurnOut]
    recommended_vocab: list[VocabBoosterItemOut] = Field(default_factory=list)
    fluency_helpers: list[RedemittelItemOut] = Field(default_factory=list)
    rescue_redemittel: list[RedemittelItemOut]
    summary: DailySessionSummaryOut | None = None
    disclaimer_uz: str = "Taxminiy baho — rasmiy imtihon natijasi emas."
