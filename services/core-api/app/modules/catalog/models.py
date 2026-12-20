"""Exam Profile Engine SQLAlchemy models:
Exam -> Level -> Module -> TaskType -> Task -> TaskVersion -> Rubric -> RubricVersion + ExamProfileVersion.
"""

from __future__ import annotations

import enum
import uuid

from sqlalchemy import Boolean, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class ContentStatus(str, enum.Enum):
    DRAFT = "draft"
    REVIEW = "review"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class Exam(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_exams"

    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    format_family: Mapped[str] = mapped_column(String(64), nullable=False)  # e.g. "goethe_format", "telc_format"
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    disclaimer_uz: Mapped[str] = mapped_column(
        String(512),
        default="Taxminiy baho, rasmiy imtihon natijasi emas.",
        nullable=False,
    )
    disclaimer_de: Mapped[str] = mapped_column(
        String(512),
        default="Unverbindliche Einschätzung, kein offizielles Prüfungsergebnis.",
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    levels: Mapped[list["ExamLevel"]] = relationship(
        "ExamLevel", back_populates="exam", cascade="all, delete-orphan"
    )


class ExamLevel(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_levels"
    __table_args__ = (UniqueConstraint("exam_id", "cefr_code", name="uq_exam_level_cefr"),)

    exam_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_exams.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cefr_code: Mapped[str] = mapped_column(String(8), nullable=False)  # A1, A2, B1, B2, C1
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    passing_score_percent: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    total_duration_minutes: Mapped[int] = mapped_column(Integer, default=165, nullable=False)

    exam: Mapped["Exam"] = relationship("Exam", back_populates="levels")
    modules: Mapped[list["ExamModule"]] = relationship(
        "ExamModule", back_populates="level", cascade="all, delete-orphan"
    )
    profile_versions: Mapped[list["ExamProfileVersion"]] = relationship(
        "ExamProfileVersion", back_populates="level", cascade="all, delete-orphan"
    )


class ExamProfileVersion(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Immutable versioned snapshot of an Exam+Level configuration preserved on every Attempt."""

    __tablename__ = "catalog_exam_profile_versions"
    __table_args__ = (UniqueConstraint("level_id", "version_tag", name="uq_level_version_tag"),)

    level_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_levels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_tag: Mapped[str] = mapped_column(String(64), nullable=False)  # e.g. "2026.1"
    snapshot_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    level: Mapped["ExamLevel"] = relationship("ExamLevel", back_populates="profile_versions")


class ExamModule(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_modules"
    __table_args__ = (UniqueConstraint("level_id", "code", name="uq_level_module_code"),)

    level_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_levels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(String(32), nullable=False)  # lesen, hoeren, schreiben, sprechen
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    max_score: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    weight_percent: Mapped[int] = mapped_column(Integer, default=25, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    level: Mapped["ExamLevel"] = relationship("ExamLevel", back_populates="modules")
    task_types: Mapped[list["TaskType"]] = relationship(
        "TaskType", back_populates="module", cascade="all, delete-orphan"
    )


class TaskType(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    """Data-driven task type definition (e.g. multiple_choice, matching, essay, roleplay_dialog)."""

    __tablename__ = "catalog_task_types"
    __table_args__ = (UniqueConstraint("module_id", "code", name="uq_module_task_type_code"),)

    module_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_modules.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    scoring_mode: Mapped[str] = mapped_column(String(32), nullable=False)  # auto | ai_text | ai_voice | hybrid
    config_schema: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    time_limit_seconds: Mapped[int] = mapped_column(Integer, default=600, nullable=False)
    max_points: Mapped[int] = mapped_column(Integer, default=25, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    module: Mapped["ExamModule"] = relationship("ExamModule", back_populates="task_types")
    tasks: Mapped[list["Task"]] = relationship(
        "Task", back_populates="task_type", cascade="all, delete-orphan"
    )


class Rubric(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_rubrics"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    module_code: Mapped[str] = mapped_column(String(32), nullable=False)
    cefr_code: Mapped[str] = mapped_column(String(8), nullable=False)

    versions: Mapped[list["RubricVersion"]] = relationship(
        "RubricVersion", back_populates="rubric", cascade="all, delete-orphan"
    )


class RubricVersion(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_rubric_versions"
    __table_args__ = (UniqueConstraint("rubric_id", "version_number", name="uq_rubric_version_num"),)

    rubric_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_rubrics.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=ContentStatus.DRAFT.value, nullable=False)
    criteria_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    max_score: Mapped[int] = mapped_column(Integer, default=100, nullable=False)

    rubric: Mapped["Rubric"] = relationship("Rubric", back_populates="versions")


class Task(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_tasks"

    task_type_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_task_types.id", ondelete="CASCADE"), nullable=False, index=True
    )
    slug: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    is_placement: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    difficulty_tag: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)
    skill_tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    task_type: Mapped["TaskType"] = relationship("TaskType", back_populates="tasks")
    versions: Mapped[list["TaskVersion"]] = relationship(
        "TaskVersion", back_populates="task", cascade="all, delete-orphan"
    )


class TaskVersion(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "catalog_task_versions"
    __table_args__ = (UniqueConstraint("task_id", "version_number", name="uq_task_version_num"),)

    task_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("catalog_tasks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rubric_version_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("catalog_rubric_versions.id", ondelete="SET NULL"), nullable=True
    )
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=ContentStatus.DRAFT.value, nullable=False)

    # Rich structured German task prompt, passages, questions, audio script, answer keys
    prompt_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    answer_key_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    task: Mapped["Task"] = relationship("Task", back_populates="versions")
    rubric_version: Mapped["RubricVersion | None"] = relationship("RubricVersion")
