"""Catalog module REST API routes (/v1/catalog)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.catalog.schemas import (
    ExamCreate,
    ExamOut,
    ExamProfileVersionCreate,
    ExamProfileVersionOut,
    FullExamProfileOut,
    LevelCreate,
    LevelOut,
    ModuleCreate,
    ModuleOut,
    RubricCreate,
    RubricVersionOut,
    TaskCreate,
    TaskOut,
    TaskTypeCreate,
    TaskTypeOut,
    TaskVersionOut,
)
from app.modules.catalog.service import CatalogService
from app.modules.identity.dependencies import AuthContext, require_roles
from app.modules.identity.models import UserRole

router = APIRouter(prefix="/catalog", tags=["Exam Profile Catalog"])


@router.get("/exams", response_model=list[ExamOut])
async def list_exams(db: AsyncSession = Depends(get_db)):
    svc = CatalogService(db)
    exams = await svc.list_exams()
    return [ExamOut.model_validate(e) for e in exams]


@router.post("/exams", response_model=ExamOut, status_code=201)
async def create_exam(
    body: ExamCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    exam = await svc.create_exam(body)
    return ExamOut.model_validate(exam)


@router.post("/exams/{exam_id}/levels", response_model=LevelOut, status_code=201)
async def create_level(
    exam_id: uuid.UUID,
    body: LevelCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    level = await svc.create_level(exam_id, body)
    return LevelOut.model_validate(level)


@router.post("/levels/{level_id}/profile-versions", response_model=ExamProfileVersionOut, status_code=201)
async def create_profile_version(
    level_id: uuid.UUID,
    body: ExamProfileVersionCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    pv = await svc.create_profile_version(level_id, body)
    return ExamProfileVersionOut.model_validate(pv)


@router.post("/levels/{level_id}/modules", response_model=ModuleOut, status_code=201)
async def create_module(
    level_id: uuid.UUID,
    body: ModuleCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    mod = await svc.create_module(level_id, body)
    return ModuleOut.model_validate(mod)


@router.post("/modules/{module_id}/task-types", response_model=TaskTypeOut, status_code=201)
async def create_task_type(
    module_id: uuid.UUID,
    body: TaskTypeCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    tt = await svc.create_task_type(module_id, body)
    return TaskTypeOut.model_validate(tt)


@router.post("/rubrics", response_model=RubricVersionOut, status_code=201)
async def create_rubric(
    body: RubricCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    _, rv = await svc.create_rubric(body)
    return RubricVersionOut.model_validate(rv)


@router.post("/tasks", response_model=TaskOut, status_code=201)
async def create_task(
    body: TaskCreate,
    _auth: AuthContext = Depends(require_roles(UserRole.CONTENT_EDITOR, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    task, tv = await svc.create_task(body)
    return TaskOut(
        id=task.id,
        task_type_id=task.task_type_id,
        slug=task.slug,
        title=task.title,
        is_placement=task.is_placement,
        difficulty_tag=task.difficulty_tag,
        skill_tags=task.skill_tags,
        latest_version=TaskVersionOut.model_validate(tv),
    )


@router.get("/mock-items")
async def list_published_mock_items(
    module_code: str | None = Query(default=None),
    cefr_code: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    return await svc.list_published_mock_items(module_code=module_code, cefr_code=cefr_code)


@router.get("/profiles/{exam_slug}/{cefr_code}", response_model=FullExamProfileOut)
async def get_exam_profile(
    exam_slug: str,
    cefr_code: str,
    db: AsyncSession = Depends(get_db),
):
    svc = CatalogService(db)
    return await svc.get_full_exam_profile(exam_slug, cefr_code.upper())
