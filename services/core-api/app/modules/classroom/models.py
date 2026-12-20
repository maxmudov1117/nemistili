"""Classroom SQLAlchemy models (School, Class, Membership, Assignment)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampSoftDeleteMixin, UUIDPrimaryKeyMixin


class School(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "classroom_schools"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[str] = mapped_column(String(128), default="Toshkent", nullable=False)
    admin_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)

    classes: Mapped[list["Classroom"]] = relationship(
        "Classroom", back_populates="school", cascade="all, delete-orphan"
    )


class Classroom(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "classroom_classes"

    school_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("classroom_schools.id", ondelete="CASCADE"), nullable=False, index=True
    )
    teacher_user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    target_cefr: Mapped[str] = mapped_column(String(8), default="B1", nullable=False)
    invite_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)

    school: Mapped["School"] = relationship("School", back_populates="classes")
    memberships: Mapped[list["Membership"]] = relationship(
        "Membership", back_populates="classroom", cascade="all, delete-orphan"
    )
    assignments: Mapped[list["Assignment"]] = relationship(
        "Assignment", back_populates="classroom", cascade="all, delete-orphan"
    )


class Membership(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "classroom_memberships"
    __table_args__ = (UniqueConstraint("class_id", "user_id", name="uq_class_member"),)

    class_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("classroom_classes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    role_in_class: Mapped[str] = mapped_column(String(32), default="student", nullable=False)  # student|teacher

    classroom: Mapped["Classroom"] = relationship("Classroom", back_populates="memberships")


class Assignment(UUIDPrimaryKeyMixin, TimestampSoftDeleteMixin, Base):
    __tablename__ = "classroom_assignments"

    class_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("classroom_classes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    task_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    classroom: Mapped["Classroom"] = relationship("Classroom", back_populates="assignments")
