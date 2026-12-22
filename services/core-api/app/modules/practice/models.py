"""Practice module SQLAlchemy models (Attempt, Response)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin, utcnow


class Attempt(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "practice_attempts"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    task_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    task_version_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False)
    exam_profile_version_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True, index=True)

    module_code: Mapped[str] = mapped_column(String(32), nullable=False)  # lesen|hoeren|schreiben|sprechen
    mode: Mapped[str] = mapped_column(String(32), default="practice", nullable=False)  # practice|mock_exam|placement
    status: Mapped[str] = mapped_column(String(32), default="in_progress", nullable=False)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    auto_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    grading_detail_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    responses: Mapped[list["Response"]] = relationship(
        "Response", back_populates="attempt", cascade="all, delete-orphan"
    )


class Response(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "practice_responses"

    attempt_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("practice_attempts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    response_type: Mapped[str] = mapped_column(String(32), nullable=False)  # structured_answers|text|audio
    text_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    answers_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # Voice / Speaking audio metadata with 30-day retention policy (TZ 9.2)
    audio_ref: Mapped[str | None] = mapped_column(String(512), nullable=True)
    audio_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    word_timestamps_json: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)

    attempt: Mapped["Attempt"] = relationship("Attempt", back_populates="responses")


class LiveAttemptResult(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Persists live Gemini-evaluated Schreiben/Sprechen AttemptResult payloads."""

    __tablename__ = "practice_live_results"

    user_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True, index=True)
    result_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    module: Mapped[str] = mapped_column(String(32), nullable=False)  # schreiben | sprechen
    target_level: Mapped[str] = mapped_column(String(8), nullable=False)
    locale: Mapped[str] = mapped_column(String(16), default="uz", nullable=False)
    result_json: Mapped[dict] = mapped_column(JSON, nullable=False)


class PlacementSession(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Adaptive 5-skill placement diagnostic session (ADR-001)."""

    __tablename__ = "practice_placement_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    self_reported_goal: Mapped[str] = mapped_column(String(16), default="unknown", nullable=False)
    variant_code: Mapped[str] = mapped_column(String(16), default="A", nullable=False)
    stage1_cefr: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    adaptive_tier: Mapped[str | None] = mapped_column(String(8), nullable=True)
    current_section: Mapped[str] = mapped_column(String(32), default="lesen", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="in_progress", nullable=False)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    replays_used_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    telemetry_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    scores_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    estimated_cefr: Mapped[str | None] = mapped_column(String(16), nullable=True)
    confidence_margin: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    weak_skills_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    result_summary_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    item_responses: Mapped[list["PlacementItemResponse"]] = relationship(
        "PlacementItemResponse", back_populates="session", cascade="all, delete-orphan"
    )


class PlacementItemResponse(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Per-item response, timing, rubric evidence, and skill telemetry for a placement session."""

    __tablename__ = "practice_placement_item_responses"

    session_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("practice_placement_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    section_code: Mapped[str] = mapped_column(String(32), nullable=False)
    item_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    cefr_tier: Mapped[str] = mapped_column(String(8), nullable=False)
    item_type: Mapped[str] = mapped_column(String(32), nullable=False)

    submitted_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    earned_points: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_points: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    time_spent_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skill_tags_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    feedback_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    audio_ref: Mapped[str | None] = mapped_column(String(512), nullable=True)
    audio_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    session: Mapped["PlacementSession"] = relationship("PlacementSession", back_populates="item_responses")


class DailySpeakingSession(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Daily Sprechen ('Gaplashish') conversational mission session (ADR-002)."""

    __tablename__ = "practice_daily_speaking_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    persona_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    mission_id: Mapped[str] = mapped_column(String(64), nullable=False)
    dialogue_mode: Mapped[str] = mapped_column(String(32), default="mission", nullable=False)
    # Practice topic of a "grammar_topic" conversation (ADR-006)
    focus_topic: Mapped[str | None] = mapped_column(String(32), nullable=True)
    learner_level: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    voice_gender: Mapped[str] = mapped_column(String(16), default="male", nullable=False)
    cefr_level: Mapped[str] = mapped_column(String(16), default="B1", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="in_progress", nullable=False)

    turn_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_turns: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    completed_goals_json: Mapped[list[int]] = mapped_column(JSON, default=list, nullable=False)
    used_vocab_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    xp_earned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    current_redemittel_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    saved_phrases_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    summary_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    turns: Mapped[list["DailySpeakingTurn"]] = relationship(
        "DailySpeakingTurn",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="DailySpeakingTurn.turn_index",
    )


class DailySpeakingTurn(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Single learner utterance + persona reply + instant micro-feedback."""

    __tablename__ = "practice_daily_speaking_turns"

    session_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("practice_daily_speaking_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    turn_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    learner_text_de: Mapped[str] = mapped_column(Text, nullable=False)
    persona_reaction_local: Mapped[str] = mapped_column(Text, default="", nullable=False)
    persona_reply_de: Mapped[str] = mapped_column(Text, nullable=False)
    persona_reply_translation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    emotion: Mapped[str] = mapped_column(String(32), default="happy", nullable=False)
    used_vocab_words_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    is_natural: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    corrected_de: Mapped[str] = mapped_column(Text, nullable=False)
    b2_upgrade_de: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    issue_tag: Mapped[str | None] = mapped_column(String(64), nullable=True)
    xp_delta: Mapped[int] = mapped_column(Integer, default=10, nullable=False)

    session: Mapped["DailySpeakingSession"] = relationship("DailySpeakingSession", back_populates="turns")


class VocabularyCard(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Saved speaking mistakes, learned German phrases, and custom learner flashcards."""

    __tablename__ = "practice_vocabulary_cards"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("identity_users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    card_type: Mapped[str] = mapped_column(String(24), default="phrase", nullable=False)  # mistake|phrase|custom
    source_session_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True)

    front_de: Mapped[str] = mapped_column(Text, nullable=False)
    back_de: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_uz: Mapped[str] = mapped_column(Text, default="", nullable=False)
    issue_tag: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cefr_level: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)

    mastered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_review_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
