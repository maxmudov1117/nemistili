"""Classroom module service interface (with CSV progress report export)."""

from __future__ import annotations

import csv
import io
import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.modules.classroom.models import Assignment, Classroom, Membership, School
from app.modules.classroom.schemas import (
    AssignmentCreate,
    ClassCreate,
    ClassProgressReport,
    SchoolCreate,
    StudentProgressRow,
)
from app.modules.identity.service import IdentityService
from app.modules.practice.service import PracticeService


class ClassroomService:
    """Declared internal service interface for the `classroom` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.identity = IdentityService(db)
        self.practice = PracticeService(db)

    async def create_school(self, admin_user_id: uuid.UUID, data: SchoolCreate) -> School:
        school = School(name=data.name, city=data.city, admin_user_id=admin_user_id)
        self.db.add(school)
        await self.db.flush()
        return school

    async def create_class(self, teacher_user_id: uuid.UUID, data: ClassCreate) -> Classroom:
        invite_code = f"SW{secrets.token_hex(3).upper()}"
        cls = Classroom(
            school_id=data.school_id,
            teacher_user_id=teacher_user_id,
            name=data.name,
            target_cefr=data.target_cefr,
            invite_code=invite_code,
        )
        self.db.add(cls)
        await self.db.flush()

        # Add teacher membership automatically
        self.db.add(Membership(class_id=cls.id, user_id=teacher_user_id, role_in_class="teacher"))
        await self.db.flush()
        return cls

    async def join_class_by_code(self, user_id: uuid.UUID, invite_code: str) -> Membership:
        stmt = select(Classroom).where(
            Classroom.invite_code == invite_code.strip().upper(),
            Classroom.deleted_at.is_(None),
        )
        cls = (await self.db.execute(stmt)).scalar_one_or_none()
        if not cls:
            raise AppError(code="CLASS_NOT_FOUND", message="Invalid class invite code.", status_code=404)

        existing = (
            await self.db.execute(
                select(Membership).where(Membership.class_id == cls.id, Membership.user_id == user_id)
            )
        ).scalar_one_or_none()
        if existing:
            return existing

        mem = Membership(class_id=cls.id, user_id=user_id, role_in_class="student")
        self.db.add(mem)
        await self.db.flush()
        return mem

    async def create_assignment(self, class_id: uuid.UUID, data: AssignmentCreate) -> Assignment:
        cls = (await self.db.execute(select(Classroom).where(Classroom.id == class_id))).scalar_one_or_none()
        if not cls:
            raise AppError(code="CLASS_NOT_FOUND", message="Classroom not found.", status_code=404)
        asgn = Assignment(
            class_id=class_id,
            task_id=data.task_id,
            title=data.title,
            instructions=data.instructions,
            due_at=data.due_at,
        )
        self.db.add(asgn)
        await self.db.flush()
        return asgn

    async def build_class_progress_report(self, class_id: uuid.UUID) -> ClassProgressReport:
        cls = (await self.db.execute(select(Classroom).where(Classroom.id == class_id))).scalar_one_or_none()
        if not cls:
            raise AppError(code="CLASS_NOT_FOUND", message="Classroom not found.", status_code=404)

        members = list(
            (
                await self.db.execute(
                    select(Membership).where(
                        Membership.class_id == class_id,
                        Membership.role_in_class == "student",
                        Membership.deleted_at.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )
        assignments = list(
            (
                await self.db.execute(
                    select(Assignment).where(Assignment.class_id == class_id, Assignment.deleted_at.is_(None))
                )
            )
            .scalars()
            .all()
        )
        assigned_task_ids = {a.task_id for a in assignments}

        student_ids = [m.user_id for m in members]
        # Cross-module lookup ONLY via IdentityService interface
        users_map = await self.identity.get_users_by_ids(student_ids)

        rows: list[StudentProgressRow] = []
        for uid in student_ids:
            user = users_map.get(uid)
            # Cross-module lookup ONLY via PracticeService interface
            attempts = await self.practice.list_user_attempts(uid, limit=100)
            completed_assigned = len(
                {a.task_id for a in attempts if a.task_id in assigned_task_ids and a.status in {"submitted", "graded"}}
            )
            scored_pcts = [
                round((a.auto_score / a.max_score) * 100.0, 2)
                for a in attempts
                if a.auto_score is not None and a.max_score and a.max_score > 0
            ]
            avg_pct = round(sum(scored_pcts) / len(scored_pcts), 2) if scored_pcts else 0.0
            rows.append(
                StudentProgressRow(
                    user_id=uid,
                    student_name=(user.full_name or "Learner") if user else "Unknown",
                    attempts_count=len(attempts),
                    completed_assignments=completed_assigned,
                    average_score_percent=avg_pct,
                )
            )

        return ClassProgressReport(
            class_id=cls.id,
            class_name=cls.name,
            target_cefr=cls.target_cefr,
            total_students=len(rows),
            total_assignments=len(assignments),
            students=rows,
        )

    async def export_class_progress_csv(self, class_id: uuid.UUID) -> str:
        report = await self.build_class_progress_report(class_id)
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "class_name",
                "target_cefr",
                "user_id",
                "student_name",
                "attempts_count",
                "completed_assignments",
                "average_score_percent",
            ]
        )
        for s in report.students:
            writer.writerow(
                [
                    report.class_name,
                    report.target_cefr,
                    str(s.user_id),
                    s.student_name,
                    s.attempts_count,
                    s.completed_assignments,
                    s.average_score_percent,
                ]
            )
        return buf.getvalue()
