"""Catalog module service interface (Exam Profile Engine)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.modules.catalog.models import (
    ContentStatus,
    Exam,
    ExamLevel,
    ExamModule,
    ExamProfileVersion,
    Rubric,
    RubricVersion,
    Task,
    TaskType,
    TaskVersion,
)
from app.modules.catalog.schemas import (
    ExamCreate,
    ExamOut,
    ExamProfileVersionCreate,
    ExamProfileVersionOut,
    FullExamProfileOut,
    LevelCreate,
    LevelOut,
    ModuleCreate,
    RubricCreate,
    TaskCreate,
    TaskTypeCreate,
)

ALLOWED_CONTENT_TRANSITIONS = {
    ContentStatus.DRAFT.value: {ContentStatus.REVIEW.value, ContentStatus.ARCHIVED.value},
    ContentStatus.REVIEW.value: {ContentStatus.PUBLISHED.value, ContentStatus.DRAFT.value},
    ContentStatus.PUBLISHED.value: {ContentStatus.ARCHIVED.value},
    ContentStatus.ARCHIVED.value: {ContentStatus.DRAFT.value},
}


class CatalogService:
    """Declared internal service interface for the `catalog` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # ── Exams & Levels ───────────────────────────────────────────────────

    async def create_exam(self, data: ExamCreate) -> Exam:
        existing = (
            await self.db.execute(select(Exam).where(Exam.slug == data.slug, Exam.deleted_at.is_(None)))
        ).scalar_one_or_none()
        if existing:
            raise AppError(code="EXAM_EXISTS", message=f"Exam '{data.slug}' already exists.", status_code=409)
        exam = Exam(**data.model_dump())
        self.db.add(exam)
        await self.db.flush()
        return exam

    async def list_exams(self) -> list[Exam]:
        stmt = select(Exam).where(Exam.deleted_at.is_(None), Exam.is_active.is_(True)).order_by(Exam.created_at.asc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_exam_by_slug(self, slug: str) -> Exam | None:
        stmt = select(Exam).where(Exam.slug == slug, Exam.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def create_level(self, exam_id: uuid.UUID, data: LevelCreate) -> ExamLevel:
        level = ExamLevel(exam_id=exam_id, **data.model_dump())
        self.db.add(level)
        await self.db.flush()
        return level

    async def list_levels(self, exam_id: uuid.UUID) -> list[ExamLevel]:
        stmt = select(ExamLevel).where(ExamLevel.exam_id == exam_id, ExamLevel.deleted_at.is_(None))
        return list((await self.db.execute(stmt)).scalars().all())

    async def create_profile_version(
        self, level_id: uuid.UUID, data: ExamProfileVersionCreate
    ) -> ExamProfileVersion:
        # Mark prior versions non-current
        prev_stmt = select(ExamProfileVersion).where(
            ExamProfileVersion.level_id == level_id,
            ExamProfileVersion.is_current.is_(True),
        )
        for prev in (await self.db.execute(prev_stmt)).scalars().all():
            prev.is_current = False

        pv = ExamProfileVersion(
            level_id=level_id,
            version_tag=data.version_tag,
            snapshot_json=data.snapshot_json,
            is_current=True,
        )
        self.db.add(pv)
        await self.db.flush()
        return pv

    async def get_current_profile_version(self, level_id: uuid.UUID) -> ExamProfileVersion | None:
        stmt = (
            select(ExamProfileVersion)
            .where(ExamProfileVersion.level_id == level_id, ExamProfileVersion.is_current.is_(True))
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    # ── Modules & TaskTypes ──────────────────────────────────────────────

    async def create_module(self, level_id: uuid.UUID, data: ModuleCreate) -> ExamModule:
        mod = ExamModule(level_id=level_id, **data.model_dump())
        self.db.add(mod)
        await self.db.flush()
        return mod

    async def create_task_type(self, module_id: uuid.UUID, data: TaskTypeCreate) -> TaskType:
        tt = TaskType(module_id=module_id, **data.model_dump())
        self.db.add(tt)
        await self.db.flush()
        return tt

    # ── Rubrics & Tasks ──────────────────────────────────────────────────

    async def create_rubric(self, data: RubricCreate) -> tuple[Rubric, RubricVersion]:
        rubric = Rubric(
            code=data.code,
            title=data.title,
            module_code=data.module_code,
            cefr_code=data.cefr_code,
        )
        self.db.add(rubric)
        await self.db.flush()

        rv = RubricVersion(
            rubric_id=rubric.id,
            version_number=1,
            status=data.status.value,
            criteria_json=data.criteria_json,
            max_score=data.max_score,
        )
        self.db.add(rv)
        await self.db.flush()
        return rubric, rv

    async def get_rubric_version(self, rubric_version_id: uuid.UUID) -> RubricVersion | None:
        stmt = select(RubricVersion).where(RubricVersion.id == rubric_version_id)
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def list_rubric_versions(self) -> list[RubricVersion]:
        stmt = select(RubricVersion).order_by(RubricVersion.created_at.desc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def create_task(self, data: TaskCreate) -> tuple[Task, TaskVersion]:
        task = Task(
            task_type_id=data.task_type_id,
            slug=data.slug,
            title=data.title,
            is_placement=data.is_placement,
            difficulty_tag=data.difficulty_tag,
            skill_tags=data.skill_tags,
        )
        self.db.add(task)
        await self.db.flush()

        tv = TaskVersion(
            task_id=task.id,
            rubric_version_id=data.rubric_version_id,
            version_number=1,
            status=data.status.value,
            prompt_json=data.prompt_json,
            answer_key_json=data.answer_key_json,
        )
        self.db.add(tv)
        await self.db.flush()
        return task, tv

    async def transition_task_version_status(
        self, task_version_id: uuid.UUID, new_status: ContentStatus
    ) -> TaskVersion:
        stmt = select(TaskVersion).where(TaskVersion.id == task_version_id)
        tv = (await self.db.execute(stmt)).scalar_one_or_none()
        if not tv:
            raise AppError(code="TASK_VERSION_NOT_FOUND", message="TaskVersion not found.", status_code=404)
        allowed = ALLOWED_CONTENT_TRANSITIONS.get(tv.status, set())
        if new_status.value not in allowed:
            raise AppError(
                code="INVALID_CONTENT_TRANSITION",
                message=f"Cannot transition TaskVersion from '{tv.status}' to '{new_status.value}'.",
                status_code=400,
            )
        tv.status = new_status.value
        await self.db.flush()
        return tv

    # ── Cross-module Query Interface ─────────────────────────────────────

    async def get_task_bundle(self, task_id: uuid.UUID) -> dict[str, Any]:
        """Return Task + latest published (or latest) TaskVersion + TaskType + Module + Level + ProfileVersion."""
        task = (await self.db.execute(select(Task).where(Task.id == task_id))).scalar_one_or_none()
        if not task:
            raise AppError(code="TASK_NOT_FOUND", message="Task not found.", status_code=404)

        tv_stmt = (
            select(TaskVersion)
            .where(TaskVersion.task_id == task.id)
            .order_by(TaskVersion.version_number.desc())
            .limit(1)
        )
        task_version = (await self.db.execute(tv_stmt)).scalar_one_or_none()
        if not task_version:
            raise AppError(code="TASK_VERSION_NOT_FOUND", message="Task has no version.", status_code=404)

        task_type = (
            await self.db.execute(select(TaskType).where(TaskType.id == task.task_type_id))
        ).scalar_one()
        module = (
            await self.db.execute(select(ExamModule).where(ExamModule.id == task_type.module_id))
        ).scalar_one()
        level = (
            await self.db.execute(select(ExamLevel).where(ExamLevel.id == module.level_id))
        ).scalar_one()
        exam = (await self.db.execute(select(Exam).where(Exam.id == level.exam_id))).scalar_one()
        profile_version = await self.get_current_profile_version(level.id)
        rubric_version = (
            await self.get_rubric_version(task_version.rubric_version_id)
            if task_version.rubric_version_id
            else None
        )

        return {
            "exam": exam,
            "level": level,
            "profile_version": profile_version,
            "module": module,
            "task_type": task_type,
            "task": task,
            "task_version": task_version,
            "rubric_version": rubric_version,
        }

    async def list_placement_tasks(self, cefr_code: str | None = None) -> list[dict[str, Any]]:
        stmt = select(Task).where(Task.is_placement.is_(True), Task.deleted_at.is_(None))
        tasks = list((await self.db.execute(stmt)).scalars().all())
        bundles = []
        for t in tasks:
            bundle = await self.get_task_bundle(t.id)
            if cefr_code and bundle["level"].cefr_code != cefr_code:
                continue
            bundles.append(bundle)
        return bundles

    async def get_full_exam_profile(self, exam_slug: str, cefr_code: str) -> FullExamProfileOut:
        exam = await self.get_exam_by_slug(exam_slug)
        if not exam:
            raise AppError(code="EXAM_NOT_FOUND", message=f"Exam '{exam_slug}' not found.", status_code=404)

        level_stmt = select(ExamLevel).where(
            ExamLevel.exam_id == exam.id,
            ExamLevel.cefr_code == cefr_code,
            ExamLevel.deleted_at.is_(None),
        )
        level = (await self.db.execute(level_stmt)).scalar_one_or_none()
        if not level:
            raise AppError(
                code="LEVEL_NOT_FOUND",
                message=f"Level '{cefr_code}' not found for exam '{exam_slug}'.",
                status_code=404,
            )

        pv = await self.get_current_profile_version(level.id)
        mod_stmt = (
            select(ExamModule)
            .where(ExamModule.level_id == level.id, ExamModule.deleted_at.is_(None))
            .order_by(ExamModule.order_index.asc())
        )
        modules = list((await self.db.execute(mod_stmt)).scalars().all())

        modules_payload = []
        for mod in modules:
            tt_stmt = (
                select(TaskType)
                .where(TaskType.module_id == mod.id, TaskType.deleted_at.is_(None))
                .order_by(TaskType.order_index.asc())
            )
            task_types = list((await self.db.execute(tt_stmt)).scalars().all())
            tt_list = []
            for tt in task_types:
                t_stmt = select(Task).where(Task.task_type_id == tt.id, Task.deleted_at.is_(None))
                tasks = list((await self.db.execute(t_stmt)).scalars().all())
                task_items = []
                for t in tasks:
                    tv = (
                        await self.db.execute(
                            select(TaskVersion)
                            .where(TaskVersion.task_id == t.id)
                            .order_by(TaskVersion.version_number.desc())
                            .limit(1)
                        )
                    ).scalar_one_or_none()
                    task_items.append(
                        {
                            "id": str(t.id),
                            "slug": t.slug,
                            "title": t.title,
                            "is_placement": t.is_placement,
                            "difficulty_tag": t.difficulty_tag,
                            "skill_tags": t.skill_tags,
                            "latest_version_id": str(tv.id) if tv else None,
                            "status": tv.status if tv else None,
                            "prompt_json": tv.prompt_json if tv else {},
                        }
                    )
                tt_list.append(
                    {
                        "id": str(tt.id),
                        "code": tt.code,
                        "title": tt.title,
                        "scoring_mode": tt.scoring_mode,
                        "time_limit_seconds": tt.time_limit_seconds,
                        "max_points": tt.max_points,
                        "tasks": task_items,
                    }
                )
            modules_payload.append(
                {
                    "id": str(mod.id),
                    "code": mod.code,
                    "title": mod.title,
                    "duration_minutes": mod.duration_minutes,
                    "max_score": mod.max_score,
                    "weight_percent": mod.weight_percent,
                    "task_types": tt_list,
                }
            )

        return FullExamProfileOut(
            exam=ExamOut.model_validate(exam),
            level=LevelOut.model_validate(level),
            profile_version=ExamProfileVersionOut.model_validate(pv) if pv else None,
            modules=modules_payload,
        )

    # ── Admin Codeless Test Management ───────────────────────────────────

    async def list_all_tasks_admin(
        self,
        module_code: str | None = None,
        cefr_code: str | None = None,
    ) -> list[dict[str, Any]]:
        stmt = select(Task).where(Task.deleted_at.is_(None)).order_by(Task.created_at.desc())
        tasks = list((await self.db.execute(stmt)).scalars().all())
        results: list[dict[str, Any]] = []
        for task in tasks:
            bundle = await self.get_task_bundle(task.id)
            if module_code and bundle["module"].code.lower() != module_code.lower():
                continue
            if cefr_code and bundle["level"].cefr_code.upper() != cefr_code.upper():
                continue
            tv = bundle["task_version"]
            results.append(
                {
                    "id": str(task.id),
                    "slug": task.slug,
                    "title": task.title,
                    "exam_slug": bundle["exam"].slug,
                    "cefr_code": bundle["level"].cefr_code,
                    "module_code": bundle["module"].code,
                    "task_type_id": str(bundle["task_type"].id),
                    "task_type_code": bundle["task_type"].code,
                    "scoring_mode": bundle["task_type"].scoring_mode,
                    "is_placement": task.is_placement,
                    "difficulty_tag": task.difficulty_tag,
                    "skill_tags": task.skill_tags,
                    "latest_version_id": str(tv.id),
                    "version_number": tv.version_number,
                    "status": tv.status,
                    "prompt_json": tv.prompt_json,
                    "answer_key_json": tv.answer_key_json,
                    "created_at": task.created_at.isoformat(),
                }
            )
        return results

    async def create_task_admin(
        self,
        *,
        module_code: str,
        cefr_code: str,
        title: str,
        slug: str | None = None,
        prompt_json: dict[str, Any] | None = None,
        answer_key_json: dict[str, Any] | None = None,
        skill_tags: list[str] | None = None,
        status: ContentStatus = ContentStatus.PUBLISHED,
        difficulty_tag: str = "standard",
        is_placement: bool = False,
        exam_slug: str | None = None,
    ) -> dict[str, Any]:
        """Codeless creation of a task for any module (lesen/hoeren/schreiben/sprechen) and CEFR level."""
        clean_mod = module_code.strip().lower()
        clean_cefr = cefr_code.strip().upper()

        # Find or create exam -> level -> module -> task_type
        exam = await self.get_exam_by_slug(exam_slug) if exam_slug else None
        if not exam:
            exams = await self.list_exams()
            exam = exams[0] if exams else None
        if not exam:
            exam = await self.create_exam(
                ExamCreate(
                    slug=exam_slug or "goethe-format-b1",
                    title="Standard Modular German Format",
                    format_family="goethe_format",
                )
            )

        lvl_stmt = select(ExamLevel).where(
            ExamLevel.exam_id == exam.id,
            ExamLevel.cefr_code == clean_cefr,
            ExamLevel.deleted_at.is_(None),
        )
        level = (await self.db.execute(lvl_stmt)).scalar_one_or_none()
        if not level:
            level = await self.create_level(
                exam.id,
                LevelCreate(cefr_code=clean_cefr, title=f"German {clean_cefr} Profile"),
            )

        mod_stmt = select(ExamModule).where(
            ExamModule.level_id == level.id,
            ExamModule.code == clean_mod,
            ExamModule.deleted_at.is_(None),
        )
        mod = (await self.db.execute(mod_stmt)).scalar_one_or_none()
        if not mod:
            mod = await self.create_module(
                level.id,
                ModuleCreate(code=clean_mod, title=clean_mod.capitalize()),
            )

        tt_stmt = (
            select(TaskType)
            .where(TaskType.module_id == mod.id, TaskType.deleted_at.is_(None))
            .order_by(TaskType.order_index.asc())
            .limit(1)
        )
        tt = (await self.db.execute(tt_stmt)).scalar_one_or_none()
        if not tt:
            scoring = "ai_voice" if clean_mod == "sprechen" else ("ai_text" if clean_mod == "schreiben" else "auto")
            tt = await self.create_task_type(
                mod.id,
                TaskTypeCreate(
                    code=f"{clean_mod}_{clean_cefr.lower()}_default",
                    title=f"{clean_mod.capitalize()} {clean_cefr}",
                    scoring_mode=scoring,
                ),
            )

        final_slug = slug or f"{clean_mod}-{clean_cefr.lower()}-{uuid.uuid4().hex[:8]}"
        task, tv = await self.create_task(
            TaskCreate(
                task_type_id=tt.id,
                slug=final_slug,
                title=title,
                is_placement=is_placement,
                difficulty_tag=difficulty_tag,
                skill_tags=skill_tags or [],
                status=status,
                prompt_json=prompt_json or {},
                answer_key_json=answer_key_json or {},
            )
        )
        return {
            "id": str(task.id),
            "slug": task.slug,
            "title": task.title,
            "exam_slug": exam.slug,
            "cefr_code": level.cefr_code,
            "module_code": mod.code,
            "task_type_id": str(tt.id),
            "task_type_code": tt.code,
            "scoring_mode": tt.scoring_mode,
            "is_placement": task.is_placement,
            "difficulty_tag": task.difficulty_tag,
            "skill_tags": task.skill_tags,
            "latest_version_id": str(tv.id),
            "version_number": tv.version_number,
            "status": tv.status,
            "prompt_json": tv.prompt_json,
            "answer_key_json": tv.answer_key_json,
            "created_at": task.created_at.isoformat(),
        }

    async def update_task_admin(
        self,
        task_id: uuid.UUID,
        *,
        title: str | None = None,
        prompt_json: dict[str, Any] | None = None,
        answer_key_json: dict[str, Any] | None = None,
        skill_tags: list[str] | None = None,
        status: ContentStatus | None = None,
        difficulty_tag: str | None = None,
        is_placement: bool | None = None,
    ) -> dict[str, Any]:
        bundle = await self.get_task_bundle(task_id)
        task: Task = bundle["task"]
        tv: TaskVersion = bundle["task_version"]

        if title is not None:
            task.title = title
        if skill_tags is not None:
            task.skill_tags = skill_tags
        if difficulty_tag is not None:
            task.difficulty_tag = difficulty_tag
        if is_placement is not None:
            task.is_placement = is_placement
        if prompt_json is not None:
            tv.prompt_json = prompt_json
        if answer_key_json is not None:
            tv.answer_key_json = answer_key_json
        if status is not None:
            tv.status = status.value

        await self.db.flush()
        return {
            "id": str(task.id),
            "slug": task.slug,
            "title": task.title,
            "exam_slug": bundle["exam"].slug,
            "cefr_code": bundle["level"].cefr_code,
            "module_code": bundle["module"].code,
            "task_type_id": str(bundle["task_type"].id),
            "task_type_code": bundle["task_type"].code,
            "scoring_mode": bundle["task_type"].scoring_mode,
            "is_placement": task.is_placement,
            "difficulty_tag": task.difficulty_tag,
            "skill_tags": task.skill_tags,
            "latest_version_id": str(tv.id),
            "version_number": tv.version_number,
            "status": tv.status,
            "prompt_json": tv.prompt_json,
            "answer_key_json": tv.answer_key_json,
            "created_at": task.created_at.isoformat(),
        }

    async def list_published_mock_items(
        self,
        *,
        module_code: str | None = None,
        cefr_code: str | None = None,
    ) -> list[dict[str, Any]]:
        """Return published CMS mock packs (`prompt_json.mock_pack == True`) with 7-day `is_new` badge."""
        norm_mod = module_code.strip().lower() if module_code else None
        if norm_mod == "horen":
            norm_mod = "hoeren"
        norm_cefr = cefr_code.strip().upper() if cefr_code else None

        stmt = (
            select(Task, TaskType, ExamModule, ExamLevel)
            .join(TaskType, Task.task_type_id == TaskType.id)
            .join(ExamModule, TaskType.module_id == ExamModule.id)
            .join(ExamLevel, ExamModule.level_id == ExamLevel.id)
            .where(Task.deleted_at.is_(None))
            .order_by(Task.created_at.desc())
        )
        if norm_mod:
            stmt = stmt.where(ExamModule.code == norm_mod)
        if norm_cefr:
            stmt = stmt.where(ExamLevel.cefr_code == norm_cefr)

        rows = (await self.db.execute(stmt)).all()
        now_utc = datetime.now(timezone.utc)
        results: list[dict[str, Any]] = []
        for task, _tt, mod, lvl in rows:
            tv_stmt = (
                select(TaskVersion)
                .where(TaskVersion.task_id == task.id)
                .order_by(TaskVersion.version_number.desc())
                .limit(1)
            )
            tv = (await self.db.execute(tv_stmt)).scalar_one_or_none()
            if not tv or tv.status != ContentStatus.PUBLISHED.value:
                continue
            pjson = tv.prompt_json or {}
            if not isinstance(pjson, dict) or pjson.get("mock_pack") is not True:
                continue

            created = task.created_at
            if created is not None:
                created_utc = created.replace(tzinfo=timezone.utc) if created.tzinfo is None else created.astimezone(timezone.utc)
                is_new = (now_utc - created_utc) <= timedelta(days=7)
                created_iso = created_utc.isoformat()
            else:
                is_new = False
                created_iso = ""

            results.append(
                {
                    "id": str(task.id),
                    "slug": task.slug,
                    "module_code": mod.code,
                    "cefr_code": lvl.cefr_code,
                    "title": task.title,
                    "prompt_json": pjson,
                    "created_at": created_iso,
                    "is_new": is_new,
                }
            )
        return results
