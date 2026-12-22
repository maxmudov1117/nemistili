"""Learning Plan module service interface."""

from __future__ import annotations

import uuid
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError
from app.modules.learning_plan.models import LearnerStreak, LearningPlan, PlanItem, SkillState
from app.modules.learning_plan.schemas import LearningPlanOut, PlanItemOut, SelfProgressOut, SkillStateOut
from app.modules.learning_plan.topics import LISTENING, READING, TOPICS, classify_topic, topic_name_uz

# Practised until the learner's own mistakes are known
DEFAULT_TOPICS = ("perfekt", "polite_requests", "nebensatz")
# Conversations alternate with reading and listening, which need no speaking minutes
_EXERCISE_CYCLE = (None, READING, None, LISTENING)
_MODULES = {READING: "lesen", LISTENING: "hoeren"}
WEAK_BELOW = 70.0

DEFAULT_DAYS_PER_WEEK = 5
DEFAULT_MINUTES = 20
_TASHKENT_OFFSET = timedelta(hours=5)
# Rest days between sessions when the whole week is still ahead
_FULL_WEEK_DAYS = {1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5]}


def _local_today() -> date:
    """Today in Tashkent, so that weeks and days match the learner's calendar."""
    return (utcnow() + _TASHKENT_OFFSET).date()


def pick_practice_days(days_per_week: int, today: int, busy: set[int]) -> list[int]:
    """Choose weekdays (1 = Monday) from today on, spread evenly.

    `busy` holds days that already have finished work; they count toward the weekly goal.
    """
    if today == 1 and not busy:
        return _FULL_WEEK_DAYS.get(days_per_week, list(range(1, days_per_week + 1)))
    free = [day for day in range(today, 8) if day not in busy]
    count = min(max(0, days_per_week - len(busy)), len(free))
    return [free[i * len(free) // count] for i in range(count)]


def _exercise_texts(code: str, day: int, minutes: int, target_cefr: str) -> dict[str, str]:
    name = topic_name_uz(code)
    kind = "Shu mavzuda suhbat" if code in TOPICS else "Mashq"
    return {
        "skill_focus": name,
        "title_uz": f"{day}-kun: {name} ({target_cefr})",
        "description_uz": f"{kind}: {minutes} daqiqa.",
    }


class LearningPlanService:
    """Declared internal service interface for the `learning_plan` module."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def record_skill_signals(
        self,
        user_id: uuid.UUID,
        weak_skills: list[str],
        score_percent: float,
    ) -> None:
        """Update SkillState records and personal streak (strictly self-comparison).

        A mistake never raises a skill, however good the rest of the session was.
        """
        mistake_score = min(55.0, score_percent)
        for key in dict.fromkeys(classify_topic(skill) or skill for skill in weak_skills):
            await self._apply_skill_score(user_id, key, mistake_score)

        await self._update_streak(user_id, score_percent)
        await self.db.flush()
        await self._bring_weak_topics_into_week(user_id)

    async def record_topic_practice(self, user_id: uuid.UUID, topic_code: str, score_percent: float) -> None:
        """Result of a conversation devoted to one topic; the only signal that can raise it."""
        await self._apply_skill_score(user_id, topic_code, score_percent)
        await self.db.flush()

    async def _apply_skill_score(self, user_id: uuid.UUID, key: str, score_percent: float) -> None:
        """`key` is a topic code, or the raw name of a skill outside the topic list."""
        states = (await self.db.execute(select(SkillState).where(SkillState.user_id == user_id))).scalars().all()
        # Older data may hold one topic under several names; they all follow the new result
        matching = [s for s in states if (s.topic_code or s.skill_key) == key]
        for state in matching:
            state.practice_count += 1
            state.mastery_score = round((state.mastery_score * 0.7) + (score_percent * 0.3), 1)
            state.is_weak = state.mastery_score < WEAK_BELOW
        if not matching:
            self.db.add(
                SkillState(
                    user_id=user_id,
                    skill_key=topic_name_uz(key) if key in TOPICS else key[:128],
                    mastery_score=score_percent,
                    practice_count=1,
                    is_weak=score_percent < WEAK_BELOW,
                )
            )
            await self.db.flush()

    async def _rank_topics(self, user_id: uuid.UUID) -> tuple[list[str], list[str]]:
        """(weak topics, all other topics), each in the order they should be practised."""
        stmt = select(SkillState).where(SkillState.user_id == user_id).order_by(SkillState.mastery_score.asc())
        states = [s for s in (await self.db.execute(stmt)).scalars().all() if s.topic_code]
        weak = list(dict.fromkeys(s.topic_code for s in states if s.is_weak))
        mastered = [code for code in dict.fromkeys(s.topic_code for s in states) if code not in weak]
        unknown = [code for code in dict.fromkeys((*DEFAULT_TOPICS, *TOPICS)) if code not in weak + mastered]
        return weak, unknown + mastered

    async def _bring_weak_topics_into_week(self, user_id: uuid.UUID) -> None:
        """Give this week's remaining general conversations to newly found weak topics."""
        plan = await self._current_plan(user_id)
        if plan is None:
            return
        stmt = (
            select(PlanItem)
            .where(PlanItem.plan_id == plan.id, PlanItem.deleted_at.is_(None))
            .order_by(PlanItem.day_of_week.asc())
        )
        items = list((await self.db.execute(stmt)).scalars().all())
        weak, _ = await self._rank_topics(user_id)
        planned = {item.topic_code for item in items}
        missing = [code for code in weak if code not in planned]
        today = _local_today().isoweekday()
        replaceable = [
            item for item in items
            if not item.completed and item.day_of_week >= today
            and item.topic_code in TOPICS and item.topic_code not in weak
        ]
        for item, code in zip(replaceable, missing):
            item.topic_code = code
            for field, text in _exercise_texts(
                code, item.day_of_week, item.estimated_minutes, plan.target_cefr
            ).items():
                setattr(item, field, text)
        await self.db.flush()

    async def complete_topic_exercise(self, user_id: uuid.UUID, topic_code: str) -> None:
        """Tick off this week's first open exercise on the topic, if there is one."""
        plan = await self._current_plan(user_id)
        if plan is None:
            return
        stmt = (
            select(PlanItem)
            .where(
                PlanItem.plan_id == plan.id,
                PlanItem.topic_code == topic_code,
                PlanItem.completed.is_(False),
                PlanItem.deleted_at.is_(None),
            )
            .order_by(PlanItem.day_of_week.asc())
            .limit(1)
        )
        item = (await self.db.execute(stmt)).scalar_one_or_none()
        if item is not None:
            item.completed = True
            await self.db.flush()

    async def _update_streak(self, user_id: uuid.UUID, score_percent: float) -> LearnerStreak:
        today = utcnow().date()
        stmt = select(LearnerStreak).where(LearnerStreak.user_id == user_id)
        streak = (await self.db.execute(stmt)).scalar_one_or_none()
        if not streak:
            streak = LearnerStreak(
                user_id=user_id,
                current_streak_days=1,
                longest_streak_days=1,
                last_activity_date=today,
                total_sessions_completed=1,
                personal_best_score=score_percent,
                previous_score=0.0,
            )
            self.db.add(streak)
            return streak

        streak.previous_score = streak.personal_best_score if streak.total_sessions_completed == 1 else streak.previous_score
        if streak.last_activity_date == today - timedelta(days=1):
            streak.current_streak_days += 1
        elif streak.last_activity_date != today:
            streak.current_streak_days = 1

        streak.longest_streak_days = max(streak.longest_streak_days, streak.current_streak_days)
        streak.last_activity_date = today
        streak.total_sessions_completed += 1
        streak.previous_score = score_percent
        streak.personal_best_score = max(streak.personal_best_score, score_percent)
        return streak

    async def generate_weekly_plan(self, user_id: uuid.UUID, target_cefr: str = "B1") -> LearningPlanOut:
        from app.modules.identity.service import IdentityService

        user = await IdentityService(self.db).get_user_by_id(user_id)
        days_per_week = (user.practice_days_per_week if user else None) or DEFAULT_DAYS_PER_WEEK
        minutes = (user.daily_practice_minutes if user else None) or DEFAULT_MINUTES
        today = _local_today()
        week_start = today - timedelta(days=today.weekday())

        # Archive any previous active plan for this week so regenerating stays clean
        finished: list[PlanItem] = []
        old_stmt = select(LearningPlan).where(
            LearningPlan.user_id == user_id,
            LearningPlan.week_start_date == week_start,
            LearningPlan.status == "active",
            LearningPlan.deleted_at.is_(None),
        )
        for old_plan in (await self.db.execute(old_stmt)).scalars().all():
            old_plan.status = "archived"
            done_stmt = select(PlanItem).where(
                PlanItem.plan_id == old_plan.id, PlanItem.completed.is_(True), PlanItem.deleted_at.is_(None)
            )
            finished.extend((await self.db.execute(done_stmt)).scalars().all())

        plan = LearningPlan(
            user_id=user_id,
            week_start_date=week_start,
            target_cefr=target_cefr,
            status="active",
        )
        self.db.add(plan)
        await self.db.flush()

        # Finished work stays visible when the plan is rebuilt
        items = [
            PlanItem(
                plan_id=plan.id,
                day_of_week=old.day_of_week,
                skill_focus=old.skill_focus,
                recommended_module=old.recommended_module,
                topic_code=old.topic_code,
                title_uz=old.title_uz,
                description_uz=old.description_uz,
                estimated_minutes=old.estimated_minutes,
                completed=True,
            )
            for old in finished
        ]

        weak, others = await self._rank_topics(user_id)
        done_topics = {old.topic_code for old in finished}
        # Topics already practised this week come last
        topics = iter(sorted(weak + others, key=lambda code: code in done_topics))
        days = pick_practice_days(days_per_week, today.isoweekday(), {old.day_of_week for old in finished})
        for position, day in enumerate(days, start=len(finished)):
            code = _EXERCISE_CYCLE[position % len(_EXERCISE_CYCLE)] or next(topics)
            items.append(
                PlanItem(
                    plan_id=plan.id,
                    day_of_week=day,
                    recommended_module=_MODULES.get(code, "sprechen"),
                    topic_code=code,
                    estimated_minutes=minutes,
                    completed=False,
                    **_exercise_texts(code, day, minutes, target_cefr),
                )
            )
        self.db.add_all(items)
        items.sort(key=lambda item: item.day_of_week)

        await self.db.flush()
        return LearningPlanOut(
            id=plan.id,
            user_id=plan.user_id,
            week_start_date=plan.week_start_date,
            target_cefr=plan.target_cefr,
            status=plan.status,
            items=[PlanItemOut.model_validate(i) for i in items],
        )

    async def _current_plan(self, user_id: uuid.UUID) -> LearningPlan | None:
        today = _local_today()
        stmt = (
            select(LearningPlan)
            .where(
                LearningPlan.user_id == user_id,
                LearningPlan.week_start_date == today - timedelta(days=today.weekday()),
                LearningPlan.status == "active",
                LearningPlan.deleted_at.is_(None),
            )
            .order_by(LearningPlan.created_at.desc())
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def reschedule_current_week(self, user_id: uuid.UUID, target_cefr: str = "B1") -> None:
        """Apply a changed schedule. Without a plan yet, the next visit creates one."""
        if await self._current_plan(user_id) is not None:
            await self.generate_weekly_plan(user_id, target_cefr=target_cefr)

    async def get_week_counts(self, user_id: uuid.UUID, days_per_week: int | None) -> tuple[int, int]:
        """Finished and planned exercises of this week; read-only."""
        plan = await self._current_plan(user_id)
        if plan is None:
            return 0, days_per_week or DEFAULT_DAYS_PER_WEEK
        stmt = select(PlanItem.completed).where(PlanItem.plan_id == plan.id, PlanItem.deleted_at.is_(None))
        done = list((await self.db.execute(stmt)).scalars().all())
        return sum(done), len(done)

    async def get_or_create_current_weekly_plan(
        self, user_id: uuid.UUID, target_cefr: str = "B1"
    ) -> LearningPlanOut:
        plan = await self._current_plan(user_id)
        if not plan:
            return await self.generate_weekly_plan(user_id, target_cefr=target_cefr)

        items_stmt = (
            select(PlanItem)
            .where(PlanItem.plan_id == plan.id, PlanItem.deleted_at.is_(None))
            .order_by(PlanItem.day_of_week.asc())
        )
        items = list((await self.db.execute(items_stmt)).scalars().all())
        return LearningPlanOut(
            id=plan.id,
            user_id=plan.user_id,
            week_start_date=plan.week_start_date,
            target_cefr=plan.target_cefr,
            status=plan.status,
            items=[PlanItemOut.model_validate(i) for i in items],
        )

    async def mark_plan_item_completed(self, user_id: uuid.UUID, item_id: uuid.UUID) -> PlanItem:
        stmt = (
            select(PlanItem)
            .join(LearningPlan, PlanItem.plan_id == LearningPlan.id)
            .where(PlanItem.id == item_id, LearningPlan.user_id == user_id)
        )
        item = (await self.db.execute(stmt)).scalar_one_or_none()
        if not item:
            raise AppError(code="PLAN_ITEM_NOT_FOUND", message="Learning plan item not found.", status_code=404)
        item.completed = True
        await self.db.flush()
        return item

    async def toggle_plan_item(self, user_id: uuid.UUID, item_id: uuid.UUID) -> PlanItem:
        stmt = (
            select(PlanItem)
            .join(LearningPlan, PlanItem.plan_id == LearningPlan.id)
            .where(PlanItem.id == item_id, LearningPlan.user_id == user_id)
        )
        item = (await self.db.execute(stmt)).scalar_one_or_none()
        if not item:
            raise AppError(code="PLAN_ITEM_NOT_FOUND", message="Learning plan item not found.", status_code=404)
        item.completed = not bool(item.completed)
        await self.db.flush()
        return item

    async def add_item_to_current_weekly_plan(
        self,
        user_id: uuid.UUID,
        *,
        skill_focus: str,
        recommended_module: str,
        title_uz: str,
        description_uz: str = "",
        estimated_minutes: int = 20,
        target_cefr: str = "B1",
    ) -> PlanItemOut:
        plan_out = await self.get_or_create_current_weekly_plan(user_id, target_cefr=target_cefr)
        clean_skill = skill_focus.strip()[:255]
        clean_mod = recommended_module.strip().lower()[:32] or "sprechen"
        if clean_mod == "horen":
            clean_mod = "hoeren"

        existing_stmt = (
            select(PlanItem)
            .where(PlanItem.plan_id == plan_out.id, PlanItem.deleted_at.is_(None))
            .order_by(PlanItem.day_of_week.asc())
        )
        existing_items = list((await self.db.execute(existing_stmt)).scalars().all())
        for ex in existing_items:
            if ex.skill_focus.strip().lower() == clean_skill.lower() and ex.recommended_module.lower() == clean_mod:
                if ex.completed:
                    ex.completed = False
                    await self.db.flush()
                return PlanItemOut.model_validate(ex)

        today = _local_today().isoweekday()
        taken = {ex.day_of_week for ex in existing_items}
        next_day = next((day for day in range(today, 8) if day not in taken), today)
        new_item = PlanItem(
            plan_id=plan_out.id,
            day_of_week=next_day,
            skill_focus=clean_skill,
            recommended_module=clean_mod,
            title_uz=title_uz.strip()[:255] or clean_skill,
            description_uz=(
                description_uz.strip()[:500]
                or f"Mock natijasi asosida {clean_mod} modulida {estimated_minutes} daqiqalik maqsadli mashq."
            ),
            estimated_minutes=max(5, min(120, int(estimated_minutes))),
            completed=False,
        )
        self.db.add(new_item)
        await self.db.flush()
        return PlanItemOut.model_validate(new_item)

    async def get_self_progress(self, user_id: uuid.UUID) -> SelfProgressOut:
        streak_stmt = select(LearnerStreak).where(LearnerStreak.user_id == user_id)
        streak = (await self.db.execute(streak_stmt)).scalar_one_or_none()

        skills_stmt = (
            select(SkillState)
            .where(SkillState.user_id == user_id, SkillState.is_weak.is_(True))
            .order_by(SkillState.mastery_score.asc())
        )
        by_topic: dict[str, SkillState] = {}
        for state in (await self.db.execute(skills_stmt)).scalars().all():
            by_topic.setdefault(state.topic_code or state.skill_key, state)
        skills = list(by_topic.values())

        if not streak:
            return SelfProgressOut(
                current_streak_days=0,
                longest_streak_days=0,
                total_sessions_completed=0,
                personal_best_score=0.0,
                delta_vs_previous=0.0,
                weak_skills=[SkillStateOut.model_validate(s) for s in skills],
            )

        return SelfProgressOut(
            current_streak_days=streak.current_streak_days,
            longest_streak_days=streak.longest_streak_days,
            total_sessions_completed=streak.total_sessions_completed,
            personal_best_score=streak.personal_best_score,
            delta_vs_previous=round(streak.personal_best_score - streak.previous_score, 2),
            weak_skills=[SkillStateOut.model_validate(s) for s in skills],
        )
