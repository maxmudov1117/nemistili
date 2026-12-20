"""Pydantic schemas for Classroom module."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class SchoolCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    city: str = "Toshkent"


class SchoolOut(BaseModel):
    id: uuid.UUID
    name: str
    city: str
    admin_user_id: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}


class ClassCreate(BaseModel):
    school_id: uuid.UUID
    name: str = Field(..., min_length=2, max_length=255)
    target_cefr: str = Field(default="B1", pattern=r"^(A1|A2|B1|B2|C1)$")


class ClassOut(BaseModel):
    id: uuid.UUID
    school_id: uuid.UUID
    teacher_user_id: uuid.UUID
    name: str
    target_cefr: str
    invite_code: str
    created_at: datetime

    model_config = {"from_attributes": True}


class JoinClassRequest(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=16)


class MembershipOut(BaseModel):
    id: uuid.UUID
    class_id: uuid.UUID
    user_id: uuid.UUID
    role_in_class: str

    model_config = {"from_attributes": True}


class AssignmentCreate(BaseModel):
    task_id: uuid.UUID
    title: str = Field(..., min_length=2, max_length=255)
    instructions: str = ""
    due_at: datetime | None = None


class AssignmentOut(BaseModel):
    id: uuid.UUID
    class_id: uuid.UUID
    task_id: uuid.UUID
    title: str
    instructions: str
    due_at: datetime | None

    model_config = {"from_attributes": True}


class StudentProgressRow(BaseModel):
    user_id: uuid.UUID
    student_name: str
    attempts_count: int
    completed_assignments: int
    average_score_percent: float


class ClassProgressReport(BaseModel):
    class_id: uuid.UUID
    class_name: str
    target_cefr: str
    total_students: int
    total_assignments: int
    students: list[StudentProgressRow]
