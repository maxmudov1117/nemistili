"""Assessment module service interface."""

from __future__ import annotations

import uuid
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import get_logger
from app.modules.assessment.models import Assessment, HumanReview
from app.modules.assessment.schemas import TeacherOverrideRequest
from app.modules.assessment.tasks import heuristic_german_scoring
from app.modules.learning_plan.service import LearningPlanService

logger = get_logger("sprachwerk.assessment.service")


class AssessmentService:
    """Declared internal service interface for the `assessment` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    async def _call_ai_gateway_async(
        self,
        module_code: str,
        content_text: str,
        prompt_version: str = "v1.0",
    ) -> dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(
                    f"{self.settings.AI_GATEWAY_URL}/v1/evaluate/{module_code}",
                    headers={"X-API-Key": self.settings.AI_GATEWAY_API_KEY},
                    json={"content": content_text, "prompt_version": prompt_version},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    data.setdefault("source", "ai_gateway")
                    return data
        except Exception as exc:
            logger.info("AI Gateway unreachable in async path, falling back cleanly", extra={"error": str(exc)})

        result = heuristic_german_scoring(module_code, content_text)
        result["prompt_version"] = prompt_version
        return result

    async def evaluate_writing_or_speaking(
        self,
        attempt_id: uuid.UUID,
        user_id: uuid.UUID,
        module_code: str,
        content_text: str,
        rubric_version_id: uuid.UUID | None = None,
        prompt_version: str = "v1.0",
    ) -> Assessment:
        """Create a new immutable Assessment record (never mutates prior records)."""
        latest = await self.get_latest_for_attempt(attempt_id)
        next_version = (latest.version_number + 1) if latest else 1

        scored = await self._call_ai_gateway_async(module_code, content_text, prompt_version)

        assessment = Assessment(
            attempt_id=attempt_id,
            user_id=user_id,
            rubric_version_id=rubric_version_id,
            version_number=next_version,
            supersedes_assessment_id=latest.id if latest else None,
            source=scored["source"],
            model_version=scored["model_version"],
            prompt_version=scored["prompt_version"],
            overall_score=float(scored["overall_score"]),
            max_score=float(scored.get("max_score", 100.0)),
            estimated_cefr=scored["estimated_cefr"],
            confidence=float(scored.get("confidence", 0.8)),
            needs_human_review=bool(scored.get("needs_human_review", False)),
            criteria_scores_json=scored.get("criteria_scores", {}),
            feedback_uz=scored.get("feedback_uz", ""),
            feedback_de=scored.get("feedback_de", ""),
            weak_skills_json=scored.get("weak_skills", []),
            disclaimer_uz=self.settings.ASSESSMENT_DISCLAIMER_UZ,
        )
        self.db.add(assessment)
        await self.db.flush()

        # Propagate weak skills to learning_plan via declared interface
        lp_svc = LearningPlanService(self.db)
        await lp_svc.record_skill_signals(
            user_id=user_id,
            weak_skills=assessment.weak_skills_json,
            score_percent=assessment.overall_score,
        )
        return assessment

    async def rescore_assessment(
        self,
        assessment_id: uuid.UUID,
        content_text: str,
        module_code: str,
        prompt_version: str = "v1.1",
    ) -> Assessment:
        """Re-scoring ALWAYS creates a new immutable Assessment linked to the prior one."""
        original = await self.get_by_id(assessment_id)
        if not original:
            raise AppError(code="ASSESSMENT_NOT_FOUND", message="Assessment not found.", status_code=404)

        return await self.evaluate_writing_or_speaking(
            attempt_id=original.attempt_id,
            user_id=original.user_id,
            module_code=module_code,
            content_text=content_text,
            rubric_version_id=original.rubric_version_id,
            prompt_version=prompt_version,
        )

    async def apply_teacher_override(
        self,
        assessment_id: uuid.UUID,
        reviewer_user_id: uuid.UUID,
        data: TeacherOverrideRequest,
    ) -> tuple[HumanReview, Assessment]:
        """Teacher/rater override creates a HumanReview AND a new immutable Assessment record."""
        original = await self.get_by_id(assessment_id)
        if not original:
            raise AppError(code="ASSESSMENT_NOT_FOUND", message="Assessment not found.", status_code=404)

        latest = await self.get_latest_for_attempt(original.attempt_id)
        next_version = (latest.version_number + 1) if latest else original.version_number + 1

        merged_criteria = dict(original.criteria_scores_json)
        merged_criteria.update(data.criterion_overrides)

        new_assessment = Assessment(
            attempt_id=original.attempt_id,
            user_id=original.user_id,
            rubric_version_id=original.rubric_version_id,
            version_number=next_version,
            supersedes_assessment_id=latest.id if latest else original.id,
            source="teacher_override",
            model_version="human-rater",
            prompt_version=original.prompt_version,
            overall_score=data.human_score,
            max_score=original.max_score,
            estimated_cefr=data.estimated_cefr,
            confidence=1.0,
            needs_human_review=False,
            criteria_scores_json=merged_criteria,
            feedback_uz=data.reviewer_notes or original.feedback_uz,
            feedback_de=original.feedback_de,
            weak_skills_json=list(original.weak_skills_json),
            disclaimer_uz=self.settings.ASSESSMENT_DISCLAIMER_UZ,
        )
        self.db.add(new_assessment)
        await self.db.flush()

        review = HumanReview(
            assessment_id=original.id,
            reviewer_user_id=reviewer_user_id,
            resulting_assessment_id=new_assessment.id,
            ai_score=original.overall_score,
            human_score=data.human_score,
            score_delta=round(data.human_score - original.overall_score, 2),
            criterion_overrides_json=data.criterion_overrides,
            reviewer_notes=data.reviewer_notes,
            calibration_eligible=data.calibration_eligible,
        )
        self.db.add(review)
        await self.db.flush()
        return review, new_assessment

    # ── Query Interfaces ─────────────────────────────────────────────────

    async def get_by_id(self, assessment_id: uuid.UUID) -> Assessment | None:
        stmt = select(Assessment).where(Assessment.id == assessment_id, Assessment.deleted_at.is_(None))
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def get_latest_for_attempt(self, attempt_id: uuid.UUID) -> Assessment | None:
        stmt = (
            select(Assessment)
            .where(Assessment.attempt_id == attempt_id, Assessment.deleted_at.is_(None))
            .order_by(Assessment.version_number.desc())
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def list_for_attempt(self, attempt_id: uuid.UUID) -> list[Assessment]:
        stmt = (
            select(Assessment)
            .where(Assessment.attempt_id == attempt_id, Assessment.deleted_at.is_(None))
            .order_by(Assessment.version_number.asc())
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def list_human_review_queue(self, limit: int = 50) -> list[Assessment]:
        stmt = (
            select(Assessment)
            .where(Assessment.needs_human_review.is_(True), Assessment.deleted_at.is_(None))
            .order_by(Assessment.created_at.desc())
            .limit(limit)
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_calibration_summary(self) -> dict[str, Any]:
        total_assessments = (
            await self.db.execute(select(func.count(Assessment.id)))
        ).scalar_one()
        reviews = list((await self.db.execute(select(HumanReview))).scalars().all())
        avg_abs_delta = (
            round(sum(abs(r.score_delta) for r in reviews) / len(reviews), 2) if reviews else 0.0
        )
        pending_queue = (
            await self.db.execute(
                select(func.count(Assessment.id)).where(Assessment.needs_human_review.is_(True))
            )
        ).scalar_one()
        return {
            "total_assessments": total_assessments,
            "human_reviews_count": len(reviews),
            "mean_absolute_score_delta": avg_abs_delta,
            "pending_human_review_count": pending_queue,
        }
