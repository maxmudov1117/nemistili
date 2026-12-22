"""Learning Plan SQLAlchemy models (SkillState, LearningPlan, PlanItem, LearnerStreak)."""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin
from app.modules.learning_plan.topics import classify_topic


class SkillState(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "lp_skill_states"
    __table_args__ = (UniqueConstraint("user_id", "skill_key", name="uq_user_skill_key"),)

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    skill_key: Mapped[str] = mapped_column(String(128), nullable=False)  # e.g. "Perfekt zamoni"
    mastery_score: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)  # 0..100
    practice_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_weak: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    @property
    def topic_code(self) -> str | None:
        """Older rows hold free-form names, so the topic is derived from the name."""
        return classify_topic(self.skill_key)


class LearningPlan(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "lp_weekly_plans"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    week_start_date: Mapped[date] = mapped_column(Date, nullable=False)
    target_cefr: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)

    items: Mapped[list["PlanItem"]] = relationship(
        "PlanItem", back_populates="plan", cascade="all, delete-orphan"
    )


class PlanItem(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "lp_plan_items"

    plan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("lp_weekly_plans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..7
    skill_focus: Mapped[str] = mapped_column(String(128), nullable=False)
    recommended_module: Mapped[str] = mapped_column(String(32), nullable=False)
    # Topic of a planned exercise (ADR-006); empty for exercises added by hand
    topic_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    title_uz: Mapped[str] = mapped_column(String(255), nullable=False)
    description_uz: Mapped[str] = mapped_column(Text, default="", nullable=False)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    plan: Mapped["LearningPlan"] = relationship("LearningPlan", back_populates="items")


class LearnerStreak(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Strictly personal progress & streak tracker (self-comparison only, no peer leaderboards)."""

    __tablename__ = "lp_learner_streaks"

    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), unique=True, nullable=False, index=True)
    current_streak_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    longest_streak_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_activity_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    total_sessions_completed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    personal_best_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    previous_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
