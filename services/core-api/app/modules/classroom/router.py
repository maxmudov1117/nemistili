"""Classroom module REST API routes (/v1/classroom)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.classroom.schemas import (
    AssignmentCreate,
    AssignmentOut,
    ClassCreate,
    ClassOut,
    ClassProgressReport,
    JoinClassRequest,
    MembershipOut,
    SchoolCreate,
    SchoolOut,
)
from app.modules.classroom.service import ClassroomService
from app.modules.identity.dependencies import AuthContext, get_current_user, require_roles
from app.modules.identity.models import User, UserRole

router = APIRouter(prefix="/classroom", tags=["Classroom & B2B Schools"])


@router.post("/schools", response_model=SchoolOut, status_code=201)
async def create_school(
    body: SchoolCreate,
    auth: AuthContext = Depends(require_roles(UserRole.SCHOOL_ADMIN, UserRole.TEACHER, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    return SchoolOut.model_validate(await svc.create_school(auth.user.id, body))


@router.post("/classes", response_model=ClassOut, status_code=201)
async def create_class(
    body: ClassCreate,
    auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    return ClassOut.model_validate(await svc.create_class(auth.user.id, body))


@router.post("/classes/join", response_model=MembershipOut, status_code=201)
async def join_class(
    body: JoinClassRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    return MembershipOut.model_validate(await svc.join_class_by_code(user.id, body.invite_code))


@router.post("/classes/{class_id}/assignments", response_model=AssignmentOut, status_code=201)
async def create_assignment(
    class_id: uuid.UUID,
    body: AssignmentCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    return AssignmentOut.model_validate(await svc.create_assignment(class_id, body))


@router.get("/classes/{class_id}/progress", response_model=ClassProgressReport)
async def get_class_progress(
    class_id: uuid.UUID,
    _auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    return await svc.build_class_progress_report(class_id)


@router.get("/classes/{class_id}/progress.csv", response_class=PlainTextResponse)
async def export_class_progress_csv(
    class_id: uuid.UUID,
    _auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = ClassroomService(db)
    csv_text = await svc.export_class_progress_csv(class_id)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="class-{class_id}-progress.csv"'},
    )
