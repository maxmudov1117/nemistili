"""Practice module service interface."""

from __future__ import annotations

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.core.storage import StorageService
from app.modules.catalog.service import CatalogService
from app.modules.identity.models import User
from app.modules.identity.schemas import VoiceTokenResponse
from app.modules.identity.service import IdentityService
from app.modules.practice.grader import grade_objective_answers
from app.modules.practice.models import (
    Attempt,
    DailySpeakingSession,
    LiveAttemptResult,
    PlacementSession,
    Response,
)
from app.modules.practice.schemas import PlacementResultResponse, PlacementStartResponse, PlacementTaskItem


class PracticeService:
    """Declared internal service interface for the `practice` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()
        self.catalog = CatalogService(db)
        self.identity = IdentityService(db)

    # ── Internal cross-module interface ──────────────────────────────────

    async def get_attempt(self, attempt_id: uuid.UUID) -> Attempt | None:
        stmt = select(Attempt).where(Attempt.id == attempt_id, Attempt.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def list_user_attempts(self, user_id: uuid.UUID, limit: int = 50) -> list[Attempt]:
        stmt = (
            select(Attempt)
            .where(Attempt.user_id == user_id, Attempt.deleted_at.is_(None))
            .order_by(Attempt.created_at.desc())
            .limit(limit)
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_latest_response(self, attempt_id: uuid.UUID) -> Response | None:
        stmt = (
            select(Response)
            .where(Response.attempt_id == attempt_id, Response.deleted_at.is_(None))
            .order_by(Response.created_at.desc())
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    # ── Attempt Lifecycle ────────────────────────────────────────────────

    async def start_attempt(
        self,
        user_id: uuid.UUID,
        task_id: uuid.UUID,
        mode: str = "practice",
    ) -> Attempt:
        bundle = await self.catalog.get_task_bundle(task_id)
        pv = bundle["profile_version"]
        attempt = Attempt(
            user_id=user_id,
            task_id=bundle["task"].id,
            task_version_id=bundle["task_version"].id,
            exam_profile_version_id=pv.id if pv else None,
            module_code=bundle["module"].code,
            mode=mode,
            status="in_progress",
            max_score=float(bundle["task_type"].max_points),
        )
        self.db.add(attempt)
        await self.db.flush()
        return attempt

    async def submit_objective_attempt(
        self,
        user_id: uuid.UUID,
        attempt_id: uuid.UUID,
        answers: dict[str, Any],
    ) -> Attempt:
        attempt = await self._require_owned_attempt(user_id, attempt_id)
        bundle = await self.catalog.get_task_bundle(attempt.task_id)
        task_version = bundle["task_version"]

        grading = grade_objective_answers(task_version.answer_key_json, answers)

        resp = Response(
            attempt_id=attempt.id,
            response_type="structured_answers",
            answers_json=answers,
        )
        self.db.add(resp)

        attempt.status = "graded"
        attempt.submitted_at = utcnow()
        attempt.auto_score = grading["earned_points"]
        attempt.max_score = grading["max_points"]
        attempt.grading_detail_json = grading
        await self.db.flush()
        return attempt

    async def submit_writing_attempt(
        self,
        user_id: uuid.UUID,
        attempt_id: uuid.UUID,
        text_content: str,
    ) -> tuple[Attempt, Response]:
        attempt = await self._require_owned_attempt(user_id, attempt_id)
        resp = Response(
            attempt_id=attempt.id,
            response_type="text",
            text_content=text_content,
        )
        self.db.add(resp)
        attempt.status = "submitted"
        attempt.submitted_at = utcnow()
        await self.db.flush()
        return attempt, resp

    @staticmethod
    def _is_safe_audio_ref(ref: str) -> bool:
        cleaned = (ref or "").strip()
        if not cleaned or "\x00" in cleaned or ".." in cleaned or cleaned.startswith("/"):
            return False
        if cleaned.startswith("receipts/"):
            return False
        return True

    async def submit_speaking_attempt(
        self,
        user_id: uuid.UUID,
        attempt_id: uuid.UUID,
        audio_ref: str,
        transcript: str,
        word_timestamps: list[dict[str, Any]],
    ) -> tuple[Attempt, Response]:
        if audio_ref and not self._is_safe_audio_ref(audio_ref):
            raise AppError(
                code="INVALID_AUDIO_REF",
                message="Invalid audio reference path.",
                status_code=400,
            )
        attempt = await self._require_owned_attempt(user_id, attempt_id)
        expires_at = utcnow() + timedelta(days=self.settings.AUDIO_RETENTION_DAYS)
        resp = Response(
            attempt_id=attempt.id,
            response_type="audio",
            audio_ref=audio_ref,
            audio_expires_at=expires_at,
            transcript=transcript,
            word_timestamps_json=word_timestamps,
        )
        self.db.add(resp)
        attempt.status = "submitted"
        attempt.submitted_at = utcnow()
        await self.db.flush()
        return attempt, resp

    async def issue_voice_token(self, user_id: uuid.UUID, attempt_id: uuid.UUID) -> VoiceTokenResponse:
        attempt = await self._require_owned_attempt(user_id, attempt_id)
        return await self.identity.issue_voice_session_token(
            user_id=user_id,
            attempt_id=str(attempt.id),
            task_id=str(attempt.task_id),
        )

    # ── Placement Test Flow ──────────────────────────────────────────────

    async def start_placement_test(self, user_id: uuid.UUID, target_cefr: str) -> PlacementStartResponse:
        bundles = await self.catalog.list_placement_tasks(cefr_code=target_cefr)
        if not bundles:
            bundles = await self.catalog.list_placement_tasks(cefr_code=None)
        if not bundles:
            raise AppError(
                code="PLACEMENT_TASKS_UNAVAILABLE",
                message="No placement tasks are currently configured.",
                status_code=404,
            )

        items: list[PlacementTaskItem] = []
        for bundle in bundles:
            attempt = await self.start_attempt(user_id=user_id, task_id=bundle["task"].id, mode="placement")
            items.append(
                PlacementTaskItem(
                    attempt_id=attempt.id,
                    task_id=bundle["task"].id,
                    module_code=bundle["module"].code,
                    title=bundle["task"].title,
                    prompt_json=bundle["task_version"].prompt_json,
                )
            )
        return PlacementStartResponse(target_cefr=target_cefr, tasks=items)

    async def evaluate_placement_summary(self, user_id: uuid.UUID) -> PlacementResultResponse:
        stmt = (
            select(Attempt)
            .where(
                Attempt.user_id == user_id,
                Attempt.mode == "placement",
                Attempt.deleted_at.is_(None),
            )
            .order_by(Attempt.created_at.desc())
            .limit(10)
        )
        attempts = list((await self.db.execute(stmt)).scalars().all())
        if not attempts:
            raise AppError(code="PLACEMENT_NOT_FOUND", message="No placement attempts found.", status_code=404)

        objective_scores = []
        weak_skills: set[str] = set()
        sprechen_included = False

        for att in attempts:
            if att.module_code == "sprechen" and att.status in {"submitted", "graded"}:
                sprechen_included = True
            if att.grading_detail_json:
                objective_scores.append(float(att.grading_detail_json.get("percent", 0.0)))
                weak_skills.update(att.grading_detail_json.get("weak_skills", []))

        avg_pct = round(sum(objective_scores) / len(objective_scores), 2) if objective_scores else 0.0
        if avg_pct >= 85:
            cefr = "B2"
        elif avg_pct >= 60:
            cefr = "B1"
        elif avg_pct >= 40:
            cefr = "A2"
        else:
            cefr = "A1"

        return PlacementResultResponse(
            estimated_cefr=cefr,
            lesen_hoeren_percent=avg_pct,
            sprechen_included=sprechen_included,
            recommended_focus_skills=sorted(weak_skills),
        )

    async def _require_owned_attempt(self, user_id: uuid.UUID, attempt_id: uuid.UUID) -> Attempt:
        attempt = await self.get_attempt(attempt_id)
        if not attempt or attempt.user_id != user_id:
            raise AppError(code="ATTEMPT_NOT_FOUND", message="Practice attempt not found.", status_code=404)
        return attempt

    # ── Privacy, Dashboard & Admin Cross-Module Helpers ──────────────────

    async def delete_user_audio_recordings(self, user_id: uuid.UUID) -> int:
        """Delete all audio recordings owned by user_id from S3/local storage and scrub audio_ref (TZ 9.2)."""
        stmt = (
            select(Response)
            .join(Attempt, Response.attempt_id == Attempt.id)
            .where(
                Attempt.user_id == user_id,
                Response.audio_ref.is_not(None),
                Response.deleted_at.is_(None),
            )
        )
        responses = list((await self.db.execute(stmt)).scalars().all())
        storage = StorageService()
        deleted = 0
        for resp in responses:
            if resp.audio_ref:
                if self._is_safe_audio_ref(resp.audio_ref):
                    storage.delete_object(resp.audio_ref)
                    deleted += 1
                resp.audio_ref = None
                resp.audio_expires_at = None
        await self.db.flush()
        return deleted

    async def get_latest_attempts_by_user_ids(self, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        if not user_ids:
            return {}
        stmt = (
            select(Attempt)
            .where(Attempt.user_id.in_(user_ids), Attempt.deleted_at.is_(None))
            .order_by(Attempt.created_at.desc())
        )
        attempts = list((await self.db.execute(stmt)).scalars().all())
        result: dict[uuid.UUID, dict[str, Any]] = {}
        for att in attempts:
            if att.user_id not in result:
                result[att.user_id] = {
                    "attempt_id": str(att.id),
                    "module_code": att.module_code,
                    "status": att.status,
                    "score": att.auto_score,
                    "max_score": att.max_score,
                    "timestamp": (att.submitted_at or att.created_at).isoformat(),
                }
        return result

    async def get_attempt_stats(self) -> dict[str, Any]:
        now = utcnow()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        fourteen_days_ago = today_start - timedelta(days=13)
        total_attempts = int(
            (await self.db.execute(select(func.count(Attempt.id)).where(Attempt.deleted_at.is_(None)))).scalar_one()
            or 0
        )
        recent = list(
            (
                await self.db.execute(
                    select(Attempt.created_at).where(
                        Attempt.deleted_at.is_(None),
                        Attempt.created_at >= fourteen_days_ago,
                    )
                )
            )
            .scalars()
            .all()
        )
        daily_attempts: dict[str, int] = {}
        for ts in recent:
            day_key = ts.date().isoformat()
            daily_attempts[day_key] = daily_attempts.get(day_key, 0) + 1
        return {
            "total_attempts": total_attempts,
            "daily_attempts": daily_attempts,
        }

    async def get_learner_dashboard(self, user: User) -> dict[str, Any]:
        """Aggregate real DB learner dashboard via module service interfaces."""
        from app.modules.billing.service import BillingService
        from app.modules.learning_plan.service import LearningPlanService

        attempts = await self.list_user_attempts(user.id, limit=20)
        module_buckets: dict[str, list[float]] = {
            "lesen": [],
            "hoeren": [],
            "schreiben": [],
            "sprechen": [],
        }
        recent_attempts: list[dict[str, Any]] = []
        for att in attempts:
            pct: float | None = None
            if att.grading_detail_json and "percent" in att.grading_detail_json:
                pct = float(att.grading_detail_json["percent"])
            elif att.auto_score is not None and att.max_score and att.max_score > 0:
                pct = round((att.auto_score / att.max_score) * 100.0, 1)
            if pct is not None and att.module_code in module_buckets:
                module_buckets[att.module_code].append(pct)

            recent_attempts.append(
                {
                    "id": str(att.id),
                    "task_id": str(att.task_id),
                    "module_code": att.module_code,
                    "module": att.module_code,
                    "mode": att.mode,
                    "source_type": "attempt",
                    "status": att.status,
                    "level": user.target_cefr_level,
                    "score": att.auto_score,
                    "score_total": round(pct or 0.0, 1),
                    "estimated_band": user.target_cefr_level,
                    "max_score": att.max_score,
                    "score_percent": pct,
                    "created_at": (att.submitted_at or att.started_at).isoformat(),
                    "started_at": att.started_at.isoformat(),
                    "submitted_at": att.submitted_at.isoformat() if att.submitted_at else None,
                }
            )

        # Include live AI Schreiben / Sprechen results owned by this user
        live_stmt = (
            select(LiveAttemptResult)
            .where(LiveAttemptResult.user_id == user.id, LiveAttemptResult.deleted_at.is_(None))
            .order_by(LiveAttemptResult.created_at.desc())
            .limit(10)
        )
        for live in (await self.db.execute(live_stmt)).scalars().all():
            payload = live.result_json or {}
            score_val = float(payload.get("scoreTotal", 0.0))
            if live.module in module_buckets:
                module_buckets[live.module].append(score_val)
            recent_attempts.append(
                {
                    "id": live.result_id,
                    "module_code": live.module,
                    "module": live.module,
                    "mode": "exam",
                    "source_type": "live_result",
                    "status": "graded",
                    "level": live.target_level,
                    "score_total": score_val,
                    "estimated_band": str(payload.get("estimatedBand") or live.target_level),
                    "created_at": live.created_at.isoformat(),
                }
            )

        # Include completed Daily Speaking sessions
        daily_stmt = (
            select(DailySpeakingSession)
            .where(
                DailySpeakingSession.user_id == user.id,
                DailySpeakingSession.deleted_at.is_(None),
            )
            .order_by(DailySpeakingSession.created_at.desc())
            .limit(20)
        )
        daily_rows = list((await self.db.execute(daily_stmt)).scalars().all())
        today_start_naive = utcnow().replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
        sessions_today = 0
        xp_today = 0
        last_persona_id: str | None = None
        for ds in daily_rows:
            if last_persona_id is None:
                last_persona_id = ds.persona_id
            ds_created_naive = ds.created_at.replace(tzinfo=None) if ds.created_at.tzinfo else ds.created_at
            if ds_created_naive >= today_start_naive:
                sessions_today += 1
                xp_today += int(ds.xp_earned or 0)
            if ds.status == "completed" and ds.summary_json:
                acc = float(ds.summary_json.get("accuracy_estimate_pct", 0.0))
                if acc > 0:
                    module_buckets["sprechen"].append(acc)
                recent_attempts.append(
                    {
                        "id": str(ds.id),
                        "module_code": "sprechen",
                        "module": "sprechen",
                        "mode": "daily",
                        "source_type": "daily_speaking",
                        "persona_id": ds.persona_id,
                        "status": "completed",
                        "level": ds.cefr_level,
                        "score_total": acc,
                        "estimated_band": str(ds.summary_json.get("estimated_band") or ds.cefr_level),
                        "created_at": (ds.completed_at or ds.created_at).isoformat(),
                    }
                )

        # Include completed Adaptive Placement sessions
        pl_stmt = (
            select(PlacementSession)
            .where(
                PlacementSession.user_id == user.id,
                PlacementSession.status == "completed",
                PlacementSession.deleted_at.is_(None),
            )
            .order_by(PlacementSession.completed_at.desc())
            .limit(5)
        )
        for pl in (await self.db.execute(pl_stmt)).scalars().all():
            scores_map = pl.scores_json or {}
            for mod_key in ("lesen", "hoeren", "schreiben", "sprechen"):
                sec_data = scores_map.get(mod_key)
                if sec_data and sec_data.get("score_percent") is not None:
                    module_buckets[mod_key].append(float(sec_data["score_percent"]))

        recent_attempts.sort(key=lambda r: str(r.get("created_at") or ""), reverse=True)
        recent_attempts = recent_attempts[:10]

        skill_scores = {
            mod: (round(sum(vals) / len(vals), 1) if vals else 0.0)
            for mod, vals in module_buckets.items()
        }

        lp_progress = await LearningPlanService(self.db).get_self_progress(user.id)
        weekly_completed, weekly_target = await LearningPlanService(self.db).get_week_counts(
            user.id, user.practice_days_per_week
        )
        active_plan = await BillingService(self.db).get_active_subscription_for_user(user.id)
        if not active_plan:
            active_plan = {
                "code": "freemium",
                "name": "Bepul (Freemium)",
                "tier": "freemium",
                "status": "active",
            }

        days_until_exam: int | None = None
        if user.target_exam_date is not None:
            days_until_exam = max(0, (user.target_exam_date - utcnow().date()).days)

        def _score_to_cefr(val: float, fallback: str) -> str:
            if val <= 0:
                return fallback
            if val >= 80:
                return "B2"
            if val >= 60:
                return "B1"
            if val >= 40:
                return "A2"
            return "A1"

        sprechen_avg = skill_scores.get("sprechen", 0.0)
        schreiben_avg = skill_scores.get("schreiben", 0.0)

        return {
            "recent_attempts": recent_attempts,
            "skill_scores": skill_scores,
            "sprechen_score": int(round(sprechen_avg)),
            "sprechen_band": _score_to_cefr(sprechen_avg, user.target_cefr_level),
            "schreiben_score": int(round(schreiben_avg)),
            "schreiben_band": _score_to_cefr(schreiben_avg, user.target_cefr_level),
            "streak_days": lp_progress.current_streak_days,
            "longest_streak_days": lp_progress.longest_streak_days,
            "total_sessions_completed": lp_progress.total_sessions_completed,
            "weekly_completed": weekly_completed,
            "weekly_target": weekly_target,
            "active_plan": active_plan,
            "plan_code": active_plan.get("code", "freemium"),
            "plan_name": active_plan.get("name", "Bepul (Freemium)"),
            "target_cefr_level": user.target_cefr_level,
            "target_exam_date": user.target_exam_date.isoformat() if user.target_exam_date else None,
            "days_until_exam": days_until_exam,
            "weak_skills": [s.model_dump() for s in lp_progress.weak_skills],
            "daily_speaking_today": {
                "sessions_today": sessions_today,
                "xp_today": xp_today,
                "last_persona_id": last_persona_id,
            },
        }
