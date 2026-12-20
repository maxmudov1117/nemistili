"""Assessment module REST API routes (/v1/assessments)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.modules.assessment.schemas import (
    AssessmentOut,
    HumanReviewOut,
    RescoreRequest,
    TeacherOverrideRequest,
    TeacherOverrideResponse,
)
from app.modules.assessment.service import AssessmentService
from app.modules.identity.dependencies import AuthContext, get_current_user, require_roles
from app.modules.identity.models import User, UserRole
from app.modules.practice.service import PracticeService

router = APIRouter(prefix="/assessments", tags=["Assessments & Calibration"])


@router.get("/attempts/{attempt_id}", response_model=list[AssessmentOut])
async def list_attempt_assessments(
    attempt_id: uuid.UUID,
    _user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    practice_svc = PracticeService(db)
    attempt = await practice_svc.get_attempt(attempt_id)
    if not attempt:
        raise AppError(code="ATTEMPT_NOT_FOUND", message="Practice attempt not found.", status_code=404)
    privileged = {UserRole.SUPER_ADMIN.value, UserRole.TEACHER.value, UserRole.RATER.value}
    if attempt.user_id != _user.id and not (set(_user.roles) & privileged):
        raise AppError(code="FORBIDDEN", message="You do not have access to these assessments.", status_code=403)
    svc = AssessmentService(db)
    records = await svc.list_for_attempt(attempt_id)
    return [AssessmentOut.model_validate(r) for r in records]


@router.post("/{assessment_id}/rescore", response_model=AssessmentOut, status_code=201)
async def rescore_assessment(
    assessment_id: uuid.UUID,
    body: RescoreRequest,
    _auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.RATER, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    assessment_svc = AssessmentService(db)
    original = await assessment_svc.get_by_id(assessment_id)
    content_text = ""
    module_code = "schreiben"
    if original:
        practice_svc = PracticeService(db)
        attempt = await practice_svc.get_attempt(original.attempt_id)
        resp = await practice_svc.get_latest_response(original.attempt_id)
        if attempt:
            module_code = attempt.module_code
        if resp:
            content_text = resp.text_content or resp.transcript or ""

    new_record = await assessment_svc.rescore_assessment(
        assessment_id=assessment_id,
        content_text=content_text,
        module_code=module_code,
        prompt_version=body.prompt_version,
    )
    return AssessmentOut.model_validate(new_record)


@router.post("/{assessment_id}/teacher-override", response_model=TeacherOverrideResponse, status_code=201)
async def teacher_override(
    assessment_id: uuid.UUID,
    body: TeacherOverrideRequest,
    auth: AuthContext = Depends(require_roles(UserRole.TEACHER, UserRole.RATER, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = AssessmentService(db)
    review, new_assessment = await svc.apply_teacher_override(
        assessment_id=assessment_id,
        reviewer_user_id=auth.user.id,
        data=body,
    )
    return TeacherOverrideResponse(
        review=HumanReviewOut.model_validate(review),
        new_assessment=AssessmentOut.model_validate(new_assessment),
    )
