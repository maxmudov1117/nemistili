"""Assessment module SQLAlchemy models (immutable Assessment + HumanReview)."""

from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class Assessment(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Immutable assessment record (TZ Section 6).

    Re-scoring NEVER mutates an existing Assessment row — it creates a new row
    referencing `supersedes_assessment_id` with incremented `version_number`.
    """

    __tablename__ = "assessment_records"

    attempt_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    rubric_version_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True)

    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    supersedes_assessment_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("assessment_records.id", ondelete="SET NULL"), nullable=True
    )

    source: Mapped[str] = mapped_column(String(32), default="ai_gateway", nullable=False)  # ai_gateway|fallback|teacher_override
    model_version: Mapped[str] = mapped_column(String(64), default="sprachwerk-rubric-v1", nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(64), default="v1.0", nullable=False)

    overall_score: Mapped[float] = mapped_column(Float, nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    estimated_cefr: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.85, nullable=False)
    needs_human_review: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    criteria_scores_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    feedback_uz: Mapped[str] = mapped_column(Text, default="", nullable=False)
    feedback_de: Mapped[str] = mapped_column(Text, default="", nullable=False)
    weak_skills_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    disclaimer_uz: Mapped[str] = mapped_column(
        String(512),
        default="Taxminiy baho, rasmiy imtihon natijasi emas.",
        nullable=False,
    )

    human_reviews: Mapped[list["HumanReview"]] = relationship(
        "HumanReview", back_populates="assessment", cascade="all, delete-orphan"
    )


class HumanReview(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Teacher / certified rater override that also feeds AI calibration metrics."""

    __tablename__ = "assessment_human_reviews"

    assessment_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("assessment_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewer_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    resulting_assessment_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True)

    ai_score: Mapped[float] = mapped_column(Float, nullable=False)
    human_score: Mapped[float] = mapped_column(Float, nullable=False)
    score_delta: Mapped[float] = mapped_column(Float, nullable=False)

    criterion_overrides_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    reviewer_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    calibration_eligible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    assessment: Mapped["Assessment"] = relationship("Assessment", back_populates="human_reviews")
