"""Adaptive 5-skill placement diagnostic orchestration, grading, dual-gate, and telemetry."""

from __future__ import annotations

import uuid
from collections import Counter
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import AppError
from app.core.logging import get_logger
from app.modules.analytics_events.schemas import EventIngestRequest
from app.modules.analytics_events.service import AnalyticsService
from app.modules.assessment.tasks import heuristic_german_scoring
from app.modules.billing.service import BillingService
from app.modules.identity.models import User
from app.modules.learning_plan.service import LearningPlanService
from app.modules.practice.live_ai import (
    evaluate_schreiben_live,
    evaluate_sprechen_live,
    reply_sprechen_live,
)
from app.modules.practice.models import PlacementItemResponse, PlacementSession
from app.modules.practice.placement_bank import (
    find_track,
    get_section_raw,
    get_stage1_payload,
    get_stage2_payload,
)
from app.modules.practice.schemas import (
    PlacementAudioPlayResponse,
    PlacementDiagnosticResultOut,
    PlacementDualGateOut,
    PlacementHistoryItemOut,
    PlacementSectionScoreOut,
    PlacementSectionSubmitRequest,
    PlacementSessionStateOut,
    PlacementSprechenReplyResponse,
)
from app.modules.practice.service import PracticeService
from app.modules.practice.tts_helper import synthesize_cached_german_tts

logger = get_logger("sprachwerk.practice.placement")

SECTION_ORDER = ["lesen", "sprachbausteine", "hoeren", "schreiben", "sprechen"]


def _norm_ans(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    s = str(value or "").strip().lower()
    if s in {"richtig", "1", "yes", "true"}:
        return "true"
    if s in {"falsch", "0", "no", "false"}:
        return "false"
    return s


def _score_to_band(score_pct: float, tier_hint: str = "B1") -> str:
    if tier_hint == "A1":
        if score_pct >= 60:
            return "A1.2"
        return "A1.1"
    if tier_hint == "A2":
        if score_pct >= 72:
            return "A2.2"
        if score_pct >= 45:
            return "A2.1"
        return "A1.2"
    if tier_hint == "B2":
        if score_pct >= 80:
            return "B2.2"
        if score_pct >= 62:
            return "B2.1"
        if score_pct >= 45:
            return "B1.2"
        return "B1.1"
    # B1
    if score_pct >= 75:
        return "B1.2"
    if score_pct >= 55:
        return "B1.1"
    if score_pct >= 38:
        return "A2.2"
    return "A2.1"


def _compute_overall_subband(overall_pct: float, tier: str, insufficient_evidence: bool) -> str:
    if tier == "A1":
        if overall_pct < 55.0 or (overall_pct < 65.0 and insufficient_evidence):
            return "A1.1"
        return "A1.2"
    if tier == "A2":
        if overall_pct < 35.0 or (overall_pct < 42.0 and insufficient_evidence):
            return "A1.2"
        if overall_pct < 60.0:
            return "A2.1"
        return "A2.2"
    if tier == "B2":
        if overall_pct < 45.0:
            return "B1.1"
        if overall_pct < 60.0:
            return "B1.2"
        if overall_pct < 78.0:
            return "B2.1"
        return "B2.2"
    # Default tier == B1
    if overall_pct < 40.0:
        return "A2.1"
    if overall_pct < 55.0:
        return "A2.2"
    if overall_pct < 74.0:
        return "B1.1"
    return "B1.2"


class AdaptivePlacementService:
    """Service layer for the 5-skill adaptive German placement diagnostic."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.settings = get_settings()

    async def create_session(
        self,
        user: User,
        *,
        self_reported_goal: str = "unknown",
        force_new: bool = False,
    ) -> PlacementSessionStateOut:
        active_stmt = (
            select(PlacementSession)
            .where(
                PlacementSession.user_id == user.id,
                PlacementSession.status == "in_progress",
                PlacementSession.deleted_at.is_(None),
            )
            .order_by(PlacementSession.created_at.desc())
        )
        active_sessions = list((await self.db.execute(active_stmt)).scalars().all())
        if active_sessions and not force_new:
            return self._to_state_out(active_sessions[0])

        for stale in active_sessions:
            stale.status = "abandoned"

        from app.modules.billing.quota import enforce_placement_quota

        await enforce_placement_quota(self.db, user)

        # Alternate variant A <-> B based on user's latest completed (or abandoned) session
        last_stmt = (
            select(PlacementSession)
            .where(
                PlacementSession.user_id == user.id,
                PlacementSession.status == "completed",
                PlacementSession.deleted_at.is_(None),
            )
            .order_by(PlacementSession.completed_at.desc(), PlacementSession.created_at.desc())
            .limit(1)
        )
        last_completed = (await self.db.execute(last_stmt)).scalar_one_or_none()
        next_variant = "B" if (last_completed and last_completed.variant_code == "A") else "A"

        session = PlacementSession(
            user_id=user.id,
            self_reported_goal=self_reported_goal,
            variant_code=next_variant,
            stage1_cefr="B1",
            adaptive_tier=None,
            current_section="lesen",
            status="in_progress",
            replays_used_json={},
            telemetry_json={"sections": {}, "total_tab_switches": 0},
            scores_json={},
            weak_skills_json=[],
        )
        self.db.add(session)
        await self.db.flush()

        await AnalyticsService(self.db).ingest_event(
            user.id,
            EventIngestRequest(
                event_name="placement_diagnostic_started",
                module_code="placement",
                properties={"variant": next_variant, "goal": self_reported_goal},
            ),
        )
        return self._to_state_out(session)

    async def get_session(self, user: User, session_id: uuid.UUID) -> PlacementSession:
        stmt = select(PlacementSession).where(
            PlacementSession.id == session_id,
            PlacementSession.deleted_at.is_(None),
        )
        session = (await self.db.execute(stmt)).scalar_one_or_none()
        if not session:
            raise AppError(
                code="PLACEMENT_SESSION_NOT_FOUND",
                message="Daraja testi sessiyasi topilmadi.",
                status_code=404,
            )
        if session.user_id != user.id:
            raise AppError(
                code="FORBIDDEN",
                message="Ushbu daraja testi sessiyasiga kirish huquqingiz yo'q.",
                status_code=403,
            )
        return session

    async def get_session_state(self, user: User, session_id: uuid.UUID) -> PlacementSessionStateOut:
        session = await self.get_session(user, session_id)
        return self._to_state_out(session)

    async def get_latest_session_state(self, user: User) -> PlacementSessionStateOut:
        stmt = (
            select(PlacementSession)
            .where(
                PlacementSession.user_id == user.id,
                PlacementSession.status.in_(["in_progress", "completed"]),
                PlacementSession.deleted_at.is_(None),
            )
            .order_by(PlacementSession.created_at.desc())
            .limit(1)
        )
        session = (await self.db.execute(stmt)).scalar_one_or_none()
        if not session:
            raise AppError(
                code="PLACEMENT_SESSION_NOT_FOUND",
                message="Hozircha faol yoki yakunlangan daraja testi mavjud emas.",
                status_code=404,
            )
        return self._to_state_out(session)

    async def list_history(self, user: User, limit: int = 10) -> list[PlacementHistoryItemOut]:
        stmt = (
            select(PlacementSession)
            .where(
                PlacementSession.user_id == user.id,
                PlacementSession.status == "completed",
                PlacementSession.deleted_at.is_(None),
            )
            .order_by(PlacementSession.completed_at.desc(), PlacementSession.created_at.desc())
            .limit(limit)
        )
        rows = list((await self.db.execute(stmt)).scalars().all())
        items: list[PlacementHistoryItemOut] = []
        for s in rows:
            summary = s.result_summary_json or {}
            dual_gate = summary.get("dual_gate") or {}
            items.append(
                PlacementHistoryItemOut(
                    session_id=s.id,
                    variant_code=s.variant_code,
                    adaptive_tier=s.adaptive_tier,
                    estimated_cefr=s.estimated_cefr,
                    overall_percent=float(summary.get("overall_percent", 0.0)),
                    dual_gate_passed=bool(dual_gate.get("dual_gate_passed", False)),
                    completed_at=s.completed_at,
                    weak_skills=list(s.weak_skills_json or []),
                )
            )
        return items

    async def record_audio_play(
        self,
        user: User,
        session_id: uuid.UUID,
        track_id: str,
    ) -> PlacementAudioPlayResponse:
        session = await self.get_session(user, session_id)
        if session.status != "in_progress":
            raise AppError(
                code="SESSION_NOT_ACTIVE",
                message="Faol bo'lmagan sessiyada audio ijro etib bo'lmaydi.",
                status_code=409,
            )
        if not session.adaptive_tier:
            raise AppError(
                code="STAGE2_NOT_UNLOCKED",
                message="Hören bo'limi Sprachbausteine tugagach ochiladi.",
                status_code=400,
            )
        track = find_track(session.variant_code, session.adaptive_tier, track_id)
        if not track:
            raise AppError(
                code="TRACK_NOT_FOUND",
                message=f"Audio trek topilmadi: {track_id}",
                status_code=404,
            )

        replays = dict(session.replays_used_json or {})
        used = int(replays.get(track_id, 0))
        max_replays = int(track.get("max_replays", 2))
        if used >= max_replays:
            raise AppError(
                code="REPLAY_LIMIT_REACHED",
                message=f"Ushbu audio trek uchun tinglash limiti ({max_replays}×) tugadi.",
                status_code=429,
            )

        used += 1
        replays[track_id] = used
        session.replays_used_json = replays
        await self.db.flush()

        return PlacementAudioPlayResponse(
            track_id=track_id,
            replays_used=used,
            max_replays=max_replays,
            replays_remaining=max(0, max_replays - used),
        )

    async def get_track_audio_bytes(
        self,
        user: User,
        session_id: uuid.UUID,
        track_id: str,
    ) -> tuple[bytes, str, str]:
        session = await self.get_session(user, session_id)
        if not session.adaptive_tier:
            raise AppError(
                code="STAGE2_NOT_UNLOCKED",
                message="Hören bo'limi hali ochilmagan.",
                status_code=400,
            )
        track = find_track(session.variant_code, session.adaptive_tier, track_id)
        if not track:
            raise AppError(code="TRACK_NOT_FOUND", message="Audio trek topilmadi.", status_code=404)

        return await synthesize_cached_german_tts(track["audio_script_de"])

    async def reply_placement_sprechen(
        self,
        user: User,
        session_id: uuid.UUID,
        *,
        history: list[dict[str, str]],
        user_text: str,
        locale: str = "uz",
    ) -> PlacementSprechenReplyResponse:
        session = await self.get_session(user, session_id)
        if session.status != "in_progress":
            raise AppError(code="SESSION_NOT_ACTIVE", message="Sessiya faol emas.", status_code=409)
        if not session.adaptive_tier:
            raise AppError(code="STAGE2_NOT_UNLOCKED", message="Sprechen hali ochilmagan.", status_code=400)

        tier = session.adaptive_tier
        raw_sprechen = get_section_raw(session.variant_code, "sprechen", tier)
        fallback_replies: list[str] = raw_sprechen["part_b"].get("fallback_replies_de") or [
            "Das ist eine gute Idee! Wann sollen wir uns dafür genau treffen?",
            "Einverstanden. Wer bringt welche Sachen mit?",
            "Perfekt, dann machen wir das so. Vielen Dank!",
        ]
        user_turns_so_far = sum(
            1 for h in history if str(h.get("role") or h.get("speaker") or "").lower() in {"user", "learner"}
        )
        turn_index = user_turns_so_far + 1
        is_final_turn = turn_index >= 3

        has_live_gemini = (
            self.settings.APP_ENV != "test"
            and bool((self.settings.GEMINI_API_KEY or "").strip())
            and not is_final_turn
        )
        if has_live_gemini:
            try:
                is_prem = await BillingService(self.db).is_user_premium(user.id)
                res = await reply_sprechen_live(
                    level=tier,
                    mode="exam",
                    phase="teil_3",
                    history=[
                        {"role": str(h.get("role") or h.get("speaker") or "user"), "text": str(h.get("text") or "")}
                        for h in history
                    ],
                    user_text=user_text,
                    locale=locale,
                    db=self.db,
                    user_id=user.id,
                    is_premium=is_prem,
                )
                return PlacementSprechenReplyResponse(
                    examiner_reply=res["examiner_text_de"],
                    turn_index=turn_index,
                    is_final_turn=is_final_turn,
                )
            except Exception as exc:
                logger.info("Placement Sprechen Gemini fallback used", extra={"error": str(exc)})

        idx = min(max(0, turn_index - 1), len(fallback_replies) - 1)
        return PlacementSprechenReplyResponse(
            examiner_reply=fallback_replies[idx],
            turn_index=turn_index,
            is_final_turn=is_final_turn,
        )

    async def submit_section(
        self,
        user: User,
        session_id: uuid.UUID,
        section_code: str,
        payload: PlacementSectionSubmitRequest,
    ) -> PlacementSessionStateOut:
        clean_sec = (section_code or "").strip().lower()
        if clean_sec not in SECTION_ORDER:
            raise AppError(code="INVALID_SECTION", message=f"Noto'g'ri bo'lim: {section_code}", status_code=400)

        session = await self.get_session(user, session_id)
        if session.status == "completed":
            raise AppError(
                code="SESSION_ALREADY_COMPLETED",
                message="Bu daraja testi allaqachon yakunlangan.",
                status_code=409,
            )
        if session.status != "in_progress":
            raise AppError(code="SESSION_NOT_ACTIVE", message="Sessiya faol emas.", status_code=409)
        if session.current_section != clean_sec:
            raise AppError(
                code="INVALID_SECTION_ORDER",
                message=f"Hozirgi navbatdagi bo'lim: '{session.current_section}'.",
                status_code=400,
            )

        telemetry = dict(session.telemetry_json or {})
        sec_tele = dict(telemetry.get("sections") or {})
        sec_tele[clean_sec] = {
            "time_spent_ms": payload.time_spent_ms,
            "tab_switches": payload.tab_switches,
            "input_mode": payload.input_mode if clean_sec == "sprechen" else "standard",
        }
        telemetry["sections"] = sec_tele
        telemetry["total_tab_switches"] = int(telemetry.get("total_tab_switches", 0)) + int(payload.tab_switches)
        session.telemetry_json = telemetry

        scores = dict(session.scores_json or {})

        if clean_sec in {"lesen", "sprachbausteine", "hoeren"}:
            section_raw = get_section_raw(session.variant_code, clean_sec, session.adaptive_tier)
            tier_label = "B1" if clean_sec in {"lesen", "sprachbausteine"} else (session.adaptive_tier or "B1")
            items = self._extract_objective_items(clean_sec, section_raw)
            earned, max_pts = await self._grade_and_persist_objective(
                session=session,
                user=user,
                section_code=clean_sec,
                cefr_tier=tier_label,
                items=items,
                answers=payload.answers,
                time_spent_ms=payload.time_spent_ms,
            )
            pct = round((earned / max_pts) * 100.0, 1) if max_pts > 0 else 0.0
            scores[clean_sec] = {
                "section_code": clean_sec,
                "score_percent": pct,
                "earned_points": round(earned, 2),
                "max_points": round(max_pts, 2),
                "cefr_band": _score_to_band(pct, tier_label),
                "insufficient_evidence": False,
                "input_mode": "objective",
                "time_spent_ms": payload.time_spent_ms,
            }
            session.scores_json = scores

            if clean_sec == "lesen":
                session.current_section = "sprachbausteine"
            elif clean_sec == "sprachbausteine":
                l_data = scores.get("lesen", {})
                sb_data = scores.get("sprachbausteine", {})
                s1_earned = float(l_data.get("earned_points", 0.0)) + float(sb_data.get("earned_points", 0.0))
                s1_max = float(l_data.get("max_points", 0.0)) + float(sb_data.get("max_points", 0.0))
                stage1_pct = (s1_earned / s1_max) * 100.0 if s1_max > 0 else 0.0
                if stage1_pct < 30.0 or (
                    (session.self_reported_goal or "").upper() == "A1" and stage1_pct < 50.0
                ):
                    session.adaptive_tier = "A1"
                elif stage1_pct < 45.0:
                    session.adaptive_tier = "A2"
                elif stage1_pct < 80.0:
                    session.adaptive_tier = "B1"
                else:
                    session.adaptive_tier = "B2"
                session.current_section = "hoeren"
            elif clean_sec == "hoeren":
                session.current_section = "schreiben"

        elif clean_sec == "schreiben":
            tier = session.adaptive_tier or "B1"
            raw_schreiben = get_section_raw(session.variant_code, "schreiben", tier)
            schreiben_score = await self._grade_and_persist_schreiben(
                session=session,
                user=user,
                tier=tier,
                raw_section=raw_schreiben,
                text_content=payload.text_content,
                time_spent_ms=payload.time_spent_ms,
                locale=payload.locale,
            )
            scores["schreiben"] = schreiben_score
            session.scores_json = scores
            session.current_section = "sprechen"

        elif clean_sec == "sprechen":
            tier = session.adaptive_tier or "B1"
            raw_sprechen = get_section_raw(session.variant_code, "sprechen", tier)
            sprechen_score = await self._grade_and_persist_sprechen(
                session=session,
                user=user,
                tier=tier,
                raw_section=raw_sprechen,
                payload=payload,
            )
            scores["sprechen"] = sprechen_score
            session.scores_json = scores
            await self._finalize_session(session=session, user=user)

        await self.db.flush()
        return self._to_state_out(session)

    # ── Internal Grading Helpers ─────────────────────────────────────────────

    @staticmethod
    def _extract_objective_items(section_code: str, raw_section: dict[str, Any]) -> list[dict[str, Any]]:
        if section_code == "lesen":
            return list(raw_section["part1"]["items"]) + list(raw_section["part2"]["items"])
        if section_code == "sprachbausteine":
            return list(raw_section["items"])
        if section_code == "hoeren":
            items: list[dict[str, Any]] = []
            for tr in raw_section.get("tracks", []):
                items.extend(tr.get("questions", []))
            return items
        return []

    async def _grade_and_persist_objective(
        self,
        *,
        session: PlacementSession,
        user: User,
        section_code: str,
        cefr_tier: str,
        items: list[dict[str, Any]],
        answers: dict[str, Any],
        time_spent_ms: int,
    ) -> tuple[float, float]:
        earned_total = 0.0
        max_total = 0.0
        per_item_ms = int(time_spent_ms / len(items)) if items and time_spent_ms > 0 else 0

        for item in items:
            qid = str(item["id"])
            pts = float(item.get("points", 1.0))
            max_total += pts
            submitted = answers.get(qid)
            expected = item["correct_answer"]
            is_correct = submitted is not None and _norm_ans(submitted) == _norm_ans(expected)
            earned = pts if is_correct else 0.0
            earned_total += earned

            rec = PlacementItemResponse(
                session_id=session.id,
                user_id=user.id,
                section_code=section_code,
                item_id=qid,
                cefr_tier=cefr_tier,
                item_type=str(item.get("type", "multiple_choice")),
                submitted_json={"answer": submitted},
                is_correct=is_correct,
                earned_points=earned,
                max_points=pts,
                time_spent_ms=per_item_ms,
                skill_tags_json=list(item.get("skill_tags", [])),
                feedback_json={
                    "prompt_de": item.get("prompt_de") or item.get("text_de", "")[:140],
                    "submitted": submitted,
                    "correct_answer": expected,
                    "explanation_uz": item.get("explanation_uz", ""),
                    "explanation_ru": item.get("explanation_ru", ""),
                    "explanation_de": item.get("explanation_de", ""),
                },
            )
            self.db.add(rec)

        await self.db.flush()
        return earned_total, max_total

    async def _grade_and_persist_schreiben(
        self,
        *,
        session: PlacementSession,
        user: User,
        tier: str,
        raw_section: dict[str, Any],
        text_content: str,
        time_spent_ms: int,
        locale: str,
    ) -> dict[str, Any]:
        cleaned = (text_content or "").strip()
        words = [w for w in cleaned.split() if w]
        word_count = len(words)

        insufficient = word_count < 15
        weak_skills: list[str] = []
        criteria: list[dict[str, Any]] = []
        evidence: list[dict[str, Any]] = []
        corrected_de = cleaned

        if insufficient:
            score_pct = round(min(20.0, word_count * 1.2), 1)
            cefr_band = "A1"
            weak_skills = ["Schreiben: Textumfang & Leitpunkte", "Satzbau & Konnektoren"]
            feedback_uz = (
                f"Yozilgan matn juda qisqa ({word_count} so'z). B1/B2 baholash uchun kamida 35–60 so'z zarur."
            )
            feedback_de = f"Text zu kurz ({word_count} Wörter). Mindestens 35–60 Wörter erforderlich."
        else:
            live_result: dict[str, Any] | None = None
            has_live_gemini = (
                self.settings.APP_ENV != "test" and bool((self.settings.GEMINI_API_KEY or "").strip())
            )
            if has_live_gemini:
                try:
                    is_prem = await BillingService(self.db).is_user_premium(user.id)
                    prompt_summary = f"{raw_section.get('prompt_de', '')}\n" + "\n".join(
                        f"- {lp}" for lp in raw_section.get("leitpunkte", [])
                    )
                    live_result = await evaluate_schreiben_live(
                        self.db,
                        prompt_id=f"placement-{session.variant_code}-{tier}",
                        prompt_text=prompt_summary,
                        text=cleaned,
                        level=tier,
                        locale=locale,
                        user_id=user.id,
                        is_premium=is_prem,
                    )
                except Exception as exc:
                    logger.info("Placement Schreiben Gemini fallback used", extra={"error": str(exc)})

            if live_result:
                score_pct = float(live_result.get("scoreTotal", 0.0))
                cefr_band = str(live_result.get("estimatedBand") or _score_to_band(score_pct, tier))
                criteria = list(live_result.get("criteria") or [])
                evidence = list(live_result.get("evidence") or [])
                corrected_de = str(live_result.get("correctedTextDe") or cleaned)
                feedback_uz = "; ".join(live_result.get("nextSteps") or [])
                feedback_de = f"Geschätztes Niveau: {cefr_band}."
                if score_pct < 65:
                    weak_skills = ["Schreiben: Grammatik & Kohärenz"]
            else:
                heur = heuristic_german_scoring("schreiben", cleaned)
                score_pct = float(heur["overall_score"])
                # Tier calibration adjustment for shorter placement prompts
                if tier == "B2" and word_count < 70:
                    score_pct = min(score_pct, 68.0)
                cefr_band = _score_to_band(score_pct, tier)
                weak_skills = list(heur.get("weak_skills") or [])
                feedback_uz = str(heur.get("feedback_uz", ""))
                feedback_de = str(heur.get("feedback_de", ""))
                criteria = [
                    {"nameDe": k.capitalize(), "score": v, "maxScore": 25}
                    for k, v in (heur.get("criteria_scores") or {}).items()
                ]

        rec = PlacementItemResponse(
            session_id=session.id,
            user_id=user.id,
            section_code="schreiben",
            item_id=f"{session.variant_code}_{tier}_W1",
            cefr_tier=tier,
            item_type="ai_writing",
            submitted_json={"text_content": cleaned, "word_count": word_count},
            is_correct=score_pct >= 60.0,
            earned_points=round(score_pct, 2),
            max_points=100.0,
            time_spent_ms=time_spent_ms,
            skill_tags_json=weak_skills,
            feedback_json={
                "word_count": word_count,
                "insufficient_evidence": insufficient,
                "criteria": criteria,
                "evidence": evidence,
                "original_text_de": cleaned,
                "corrected_text_de": corrected_de,
                "feedback_uz": feedback_uz,
                "feedback_de": feedback_de,
            },
        )
        self.db.add(rec)
        await self.db.flush()

        return {
            "section_code": "schreiben",
            "score_percent": round(score_pct, 1),
            "earned_points": round(score_pct, 1),
            "max_points": 100.0,
            "cefr_band": cefr_band,
            "insufficient_evidence": insufficient,
            "input_mode": "text",
            "time_spent_ms": time_spent_ms,
        }

    async def _grade_and_persist_sprechen(
        self,
        *,
        session: PlacementSession,
        user: User,
        tier: str,
        raw_section: dict[str, Any],
        payload: PlacementSectionSubmitRequest,
    ) -> dict[str, Any]:
        if payload.audio_ref and not PracticeService._is_safe_audio_ref(payload.audio_ref):
            raise AppError(
                code="INVALID_AUDIO_REF",
                message="Noto'g'ri audio fayl manzili.",
                status_code=400,
            )

        part_a = (payload.part_a_transcript or "").strip()
        learner_dialogue_texts = [
            str(t.get("text") or "").strip()
            for t in payload.dialogue_turns
            if str(t.get("speaker") or "learner").lower() in {"learner", "user", "student", "candidate"}
            and str(t.get("text") or "").strip()
        ]
        combined_text = " ".join([part_a, *learner_dialogue_texts]).strip()
        words = [w for w in combined_text.split() if w]
        word_count = len(words)

        insufficient = word_count < 5
        weak_skills: list[str] = []
        criteria: list[dict[str, Any]] = []
        evidence: list[dict[str, Any]] = []
        corrected_de = combined_text

        if insufficient:
            # Anti-fake Sprechen guard: empty/silent/minimal submission gets 0.0, never a fake 69!
            score_pct = 0.0
            cefr_band = "A1"
            weak_skills = ["Sprechen: Mündliche Interaktion & Fluss", "taklif/rozilik berish iboralari"]
            feedback_uz = (
                "Og'zaki javob yetarli emas (< 5 so'z). Haqiqiy darajani o'lchash uchun "
                "mikrofonga nemis tilida javob bering."
            )
            feedback_de = "Zu wenig Sprachdaten (< 5 Wörter) für eine Bewertung."
        else:
            live_result: dict[str, Any] | None = None
            has_live_gemini = (
                self.settings.APP_ENV != "test" and bool((self.settings.GEMINI_API_KEY or "").strip())
            )
            if has_live_gemini:
                try:
                    is_prem = await BillingService(self.db).is_user_premium(user.id)
                    transcript_turns: list[dict[str, Any]] = []
                    if part_a:
                        transcript_turns.append(
                            {"speaker": "examiner", "text": raw_section["part_a"]["prompt_de"], "timestamp_sec": 0.0}
                        )
                        transcript_turns.append({"speaker": "learner", "text": part_a, "timestamp_sec": 12.0})
                    for idx, turn in enumerate(payload.dialogue_turns):
                        transcript_turns.append(
                            {
                                "speaker": str(turn.get("speaker") or "learner"),
                                "text": str(turn.get("text") or ""),
                                "timestamp_sec": float(turn.get("timestamp_sec") or (40 + idx * 12)),
                            }
                        )
                    live_result = await evaluate_sprechen_live(
                        self.db,
                        level=tier,
                        transcript=transcript_turns,
                        locale=payload.locale,
                        user_id=user.id,
                        is_premium=is_prem,
                    )
                except Exception as exc:
                    logger.info("Placement Sprechen Gemini fallback used", extra={"error": str(exc)})

            if live_result:
                score_pct = float(live_result.get("scoreTotal", 0.0))
                cefr_band = str(live_result.get("estimatedBand") or _score_to_band(score_pct, tier))
                criteria = list(live_result.get("criteria") or [])
                evidence = list(live_result.get("evidence") or [])
                corrected_de = str(live_result.get("correctedTextDe") or combined_text)
                feedback_uz = "; ".join(live_result.get("nextSteps") or [])
                feedback_de = f"Geschätztes Sprechniveau: {cefr_band}."
                if score_pct < 65:
                    weak_skills = ["taklif/rozilik berish iboralari", "Sprechen: Aussprache & Satzbau"]
            else:
                heur = heuristic_german_scoring("sprechen", combined_text)
                score_pct = float(heur["overall_score"])
                if len(learner_dialogue_texts) >= 2 and word_count >= 45:
                    score_pct = min(100.0, score_pct + 6.0)
                if payload.input_mode == "text_fallback":
                    # Text fallback cannot verify pronunciation; annotate clearly without awarding bonus
                    score_pct = min(score_pct, 82.0)
                cefr_band = _score_to_band(score_pct, tier)
                weak_skills = list(heur.get("weak_skills") or [])
                feedback_uz = str(heur.get("feedback_uz", ""))
                if payload.input_mode == "text_fallback":
                    feedback_uz += " (Matn orqali baholandi — talaffuz tekshirilmadi.)"
                feedback_de = str(heur.get("feedback_de", ""))
                criteria = [
                    {"nameDe": k.capitalize(), "score": v, "maxScore": 25}
                    for k, v in (heur.get("criteria_scores") or {}).items()
                ]

        audio_expires = (
            utcnow() + timedelta(days=self.settings.AUDIO_RETENTION_DAYS) if payload.audio_ref else None
        )
        rec = PlacementItemResponse(
            session_id=session.id,
            user_id=user.id,
            section_code="sprechen",
            item_id=f"{session.variant_code}_{tier}_S1",
            cefr_tier=tier,
            item_type="ai_voice",
            submitted_json={
                "part_a_transcript": part_a,
                "dialogue_turns": payload.dialogue_turns,
                "input_mode": payload.input_mode,
                "audio_duration_sec": payload.audio_duration_sec,
                "word_count": word_count,
            },
            is_correct=score_pct >= 60.0 and not insufficient,
            earned_points=round(score_pct, 2),
            max_points=100.0,
            time_spent_ms=payload.time_spent_ms,
            skill_tags_json=weak_skills,
            feedback_json={
                "word_count": word_count,
                "input_mode": payload.input_mode,
                "insufficient_evidence": insufficient,
                "criteria": criteria,
                "evidence": evidence,
                "original_text_de": combined_text,
                "corrected_text_de": corrected_de,
                "feedback_uz": feedback_uz,
                "feedback_de": feedback_de,
            },
            audio_ref=payload.audio_ref,
            audio_expires_at=audio_expires,
        )
        self.db.add(rec)
        await self.db.flush()

        return {
            "section_code": "sprechen",
            "score_percent": round(score_pct, 1),
            "earned_points": round(score_pct, 1),
            "max_points": 100.0,
            "cefr_band": cefr_band,
            "insufficient_evidence": insufficient,
            "input_mode": payload.input_mode,
            "time_spent_ms": payload.time_spent_ms,
        }

    async def _finalize_session(self, *, session: PlacementSession, user: User) -> None:
        scores = dict(session.scores_json or {})
        tier = session.adaptive_tier or "B1"

        l_pct = float((scores.get("lesen") or {}).get("score_percent", 0.0))
        sb_pct = float((scores.get("sprachbausteine") or {}).get("score_percent", 0.0))
        h_pct = float((scores.get("hoeren") or {}).get("score_percent", 0.0))
        w_pct = float((scores.get("schreiben") or {}).get("score_percent", 0.0))
        s_pct = float((scores.get("sprechen") or {}).get("score_percent", 0.0))

        # telc Dual-Gate weighting: Written (75%) = L 25% + SB 10% + H 25% + W 15%; Oral (25%) = S 25%
        written_gate_pct = round((0.25 * l_pct + 0.10 * sb_pct + 0.25 * h_pct + 0.15 * w_pct) / 0.75, 1)
        written_points_225 = round(written_gate_pct * 2.25, 1)
        written_passed = written_gate_pct >= 60.0

        oral_gate_pct = round(s_pct, 1)
        oral_points_75 = round(oral_gate_pct * 0.75, 1)
        oral_passed = oral_gate_pct >= 60.0

        total_points_300 = round(written_points_225 + oral_points_75, 1)
        overall_pct = round(0.75 * written_gate_pct + 0.25 * oral_gate_pct, 1)
        dual_gate_passed = written_passed and oral_passed
        gate_mismatch = written_passed != oral_passed

        any_insufficient = bool((scores.get("schreiben") or {}).get("insufficient_evidence")) or bool(
            (scores.get("sprechen") or {}).get("insufficient_evidence")
        )
        overall_band = _compute_overall_subband(overall_pct, tier, any_insufficient)

        telemetry = session.telemetry_json or {}
        tab_switches = int(telemetry.get("total_tab_switches", 0))
        sprechen_mode = (scores.get("sprechen") or {}).get("input_mode", "voice")

        margin = 5
        if sprechen_mode == "text_fallback":
            margin += 2
        if tab_switches > 3:
            margin += 2
        if any_insufficient:
            margin += 2

        # Collect item responses to aggregate weak skills & build detailed review
        resp_stmt = (
            select(PlacementItemResponse)
            .where(PlacementItemResponse.session_id == session.id, PlacementItemResponse.deleted_at.is_(None))
            .order_by(PlacementItemResponse.created_at.asc())
        )
        item_rows = list((await self.db.execute(resp_stmt)).scalars().all())

        weak_counter: Counter[str] = Counter()
        item_reviews: list[dict[str, Any]] = []
        productive_reviews: dict[str, Any] = {}

        for row in item_rows:
            if row.section_code in {"schreiben", "sprechen"}:
                productive_reviews[row.section_code] = row.feedback_json
                for tag in row.skill_tags_json or []:
                    weak_counter[tag] += 2
            else:
                fb = row.feedback_json or {}
                item_reviews.append(
                    {
                        "section_code": row.section_code,
                        "item_id": row.item_id,
                        "is_correct": bool(row.is_correct),
                        "prompt_de": fb.get("prompt_de", ""),
                        "submitted": fb.get("submitted"),
                        "correct_answer": fb.get("correct_answer"),
                        "explanation_uz": fb.get("explanation_uz", ""),
                        "explanation_ru": fb.get("explanation_ru", ""),
                        "explanation_de": fb.get("explanation_de", ""),
                        "skill_tags": list(row.skill_tags_json or []),
                    }
                )
                if not row.is_correct:
                    for tag in row.skill_tags_json or []:
                        weak_counter[tag] += 1

        weak_skills = [tag for tag, _ in weak_counter.most_common(6)]

        # Propagate real skill signals into LearningPlanService
        if weak_skills:
            await LearningPlanService(self.db).record_skill_signals(
                user_id=user.id,
                weak_skills=weak_skills,
                score_percent=overall_pct,
            )

        section_list = [
            PlacementSectionScoreOut(**scores[sec]).model_dump()
            for sec in SECTION_ORDER
            if sec in scores
        ]
        dual_gate_obj = PlacementDualGateOut(
            written_gate_pct=written_gate_pct,
            written_points_225=written_points_225,
            written_passed=written_passed,
            oral_gate_pct=oral_gate_pct,
            oral_points_75=oral_points_75,
            oral_passed=oral_passed,
            total_points_300=total_points_300,
            overall_pct=overall_pct,
            dual_gate_passed=dual_gate_passed,
            gate_mismatch=gate_mismatch,
        )

        result_out = PlacementDiagnosticResultOut(
            estimated_cefr=overall_band,
            adaptive_tier=tier,
            confidence_margin=margin,
            overall_percent=overall_pct,
            dual_gate=dual_gate_obj,
            sections=[PlacementSectionScoreOut(**s) for s in section_list],
            weak_skills=weak_skills,
            item_reviews=item_reviews,
            productive_reviews=productive_reviews,
            disclaimer_uz=self.settings.ASSESSMENT_DISCLAIMER_UZ,
            disclaimer_de=self.settings.ASSESSMENT_DISCLAIMER_DE,
        )

        session.estimated_cefr = overall_band
        session.confidence_margin = margin
        session.weak_skills_json = weak_skills
        session.result_summary_json = result_out.model_dump()
        session.status = "completed"
        session.completed_at = utcnow()
        session.current_section = "result"

        await AnalyticsService(self.db).ingest_event(
            user.id,
            EventIngestRequest(
                event_name="placement_diagnostic_completed",
                module_code="placement",
                properties={
                    "variant": session.variant_code,
                    "adaptive_tier": tier,
                    "estimated_cefr": overall_band,
                    "overall_pct": overall_pct,
                    "dual_gate_passed": dual_gate_passed,
                },
            ),
        )

    def _to_state_out(self, session: PlacementSession) -> PlacementSessionStateOut:
        stage1 = get_stage1_payload(session.variant_code)
        stage2 = (
            get_stage2_payload(session.variant_code, session.adaptive_tier)
            if session.adaptive_tier
            else None
        )
        result = (
            PlacementDiagnosticResultOut(**session.result_summary_json)
            if session.result_summary_json
            else None
        )
        return PlacementSessionStateOut(
            session_id=session.id,
            variant_code=session.variant_code,
            self_reported_goal=session.self_reported_goal,
            stage1_cefr=session.stage1_cefr,
            adaptive_tier=session.adaptive_tier,
            current_section=session.current_section,
            status=session.status,
            started_at=session.started_at,
            completed_at=session.completed_at,
            replays_used=dict(session.replays_used_json or {}),
            scores=dict(session.scores_json or {}),
            stage1=stage1,
            stage2=stage2,
            result=result,
            disclaimer_uz=self.settings.ASSESSMENT_DISCLAIMER_UZ,
        )
