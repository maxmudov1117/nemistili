"""3-pass CEFR Assessment Pipeline with evidence verification, prosody & pronunciation merge."""

from __future__ import annotations

import json
import re
import statistics
from collections import Counter
from typing import Any

from pydantic import ValidationError

from ai_gateway.gateway import AIGateway
from ai_gateway.prompts.injection import detect_prompt_injection
from ai_gateway.prompts.registry import build_assessment_messages
from ai_gateway.rubrics import load_rubric
from ai_gateway.schemas import (
    CEFR_TO_INT,
    INT_TO_CEFR,
    OFFICIAL_DISCLAIMER,
    AssessmentResult,
    CEFRLevel,
    CriterionScore,
    EvidenceItem,
    OverallAssessment,
    ProsodyFeatures,
    VerbatimTranscript,
)

_HESITATION_TOKENS = {"äh", "ähm", "hm", "öh", "hmm", "euh"}
_PAUSE_THRESHOLD_SEC = 0.40


def _normalize_for_match(text: str) -> str:
    """Normalize whitespace and punctuation for verbatim evidence verification."""
    lowered = text.lower()
    alnum = re.sub(r"[^\w\säöüß]", " ", lowered)
    return " ".join(alnum.split())


def extract_prosody_features(transcript: VerbatimTranscript) -> ProsodyFeatures:
    """Extract speech rate, pauses, and hesitation counts from verbatim word timestamps."""
    words = transcript.words
    if not words:
        word_count = len(transcript.text.split())
        duration_min = max(transcript.duration_sec / 60.0, 1.0 / 60.0)
        hesitations = sum(
            1 for w in transcript.text.split() if w.lower().strip(",.?!;:") in _HESITATION_TOKENS
        )
        return ProsodyFeatures(
            speech_rate_wpm=round(word_count / duration_min, 1) if transcript.duration_sec > 0 else 0.0,
            pause_count=0,
            avg_pause_sec=0.0,
            hesitation_count=hesitations,
        )

    pauses: list[float] = []
    hesitation_count = 0
    for idx, word in enumerate(words):
        cleaned = word.word.lower().strip(",.?!;:")
        if cleaned in _HESITATION_TOKENS:
            hesitation_count += 1
        if idx > 0:
            gap = round(word.t_start - words[idx - 1].t_end, 3)
            if gap >= _PAUSE_THRESHOLD_SEC:
                pauses.append(gap)

    duration_sec = max(transcript.duration_sec, words[-1].t_end - words[0].t_start, 1.0)
    wpm = round((len(words) / duration_sec) * 60.0, 1)
    avg_pause = round(sum(pauses) / len(pauses), 3) if pauses else 0.0

    return ProsodyFeatures(
        speech_rate_wpm=wpm,
        pause_count=len(pauses),
        avg_pause_sec=avg_pause,
        hesitation_count=hesitation_count,
    )


def validate_evidence_against_transcript(
    result: AssessmentResult,
    transcript_text: str,
) -> list[str]:
    """Verify every criterion's evidence quotes actually appear in the learner transcript."""
    norm_transcript = _normalize_for_match(transcript_text)
    errors: list[str] = []
    for crit in result.criteria:
        if not crit.evidence:
            errors.append(f"Criterion '{crit.id}' has empty evidence")
            continue
        for ev in crit.evidence:
            norm_quote = _normalize_for_match(ev.quote)
            if not norm_quote or norm_quote not in norm_transcript:
                errors.append(
                    f"Criterion '{crit.id}' quote not found in verbatim transcript: {ev.quote!r}"
                )
    return errors


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _aggregate_cefr_levels(levels: list[CEFRLevel]) -> CEFRLevel:
    """Majority vote with median fallback on 3-way tie."""
    counts = Counter(levels)
    top_level, top_count = counts.most_common(1)[0]
    if top_count >= 2:
        return top_level
    nums = sorted(CEFR_TO_INT[lv] for lv in levels)
    median_num = int(round(statistics.median(nums)))
    return INT_TO_CEFR[max(1, min(5, median_num))]


def _confidence_interval_label(levels: list[CEFRLevel], aggregated: CEFRLevel) -> str:
    nums = [CEFR_TO_INT[lv] for lv in levels]
    lo, hi = INT_TO_CEFR[min(nums)], INT_TO_CEFR[max(nums)]
    if lo == hi:
        return f"{aggregated} (taxminiy daraja: {lo})"
    return f"{lo}–{hi} (taxminiy daraja: {aggregated})"


class AssessmentPipeline:
    """3-pass CEFR Assessment Pipeline (TZ 4.4 & 4.5)."""

    def __init__(
        self,
        gateway: AIGateway,
        *,
        num_passes: int = 3,
        max_evidence_retries: int = 2,
        disagreement_score_threshold: float = 15.0,
        disagreement_band_threshold: int = 1,
        min_confidence_threshold: float = 0.60,
    ) -> None:
        self.gateway = gateway
        self.num_passes = max(1, num_passes)
        self.max_evidence_retries = max(0, max_evidence_retries)
        self.disagreement_score_threshold = disagreement_score_threshold
        self.disagreement_band_threshold = disagreement_band_threshold
        self.min_confidence_threshold = min_confidence_threshold

    async def _run_single_pass(
        self,
        *,
        task_id: str,
        rubric: dict[str, Any],
        transcript_text: str,
        prosody: ProsodyFeatures | None,
        temperature: float,
        session_id: str | None,
        trace_id: str | None,
    ) -> AssessmentResult:
        retry_reason: str | None = None
        last_error: str = "Unknown assessment failure"

        for attempt in range(self.max_evidence_retries + 1):
            messages = build_assessment_messages(
                task_id=task_id,
                rubric=rubric,
                transcript_text=transcript_text,
                prosody=prosody,
                retry_reason=retry_reason,
            )
            resp = await self.gateway.generate(
                messages,
                session_id=session_id,
                trace_id=trace_id,
                prompt_version="assessor_v1",
                temperature=temperature,
                max_tokens=2048,
                json_mode=True,
                cache_key=f"rubric:{rubric.get('rubric_version', 'v1')}",
            )

            try:
                raw_payload: dict[str, Any] = json.loads(_strip_json_fences(resp.text))
                raw_payload["disclaimer"] = OFFICIAL_DISCLAIMER
                parsed = AssessmentResult.model_validate(raw_payload)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_error = f"Schema validation failed: {exc}"
                retry_reason = last_error
                continue

            evidence_errors = validate_evidence_against_transcript(parsed, transcript_text)
            if evidence_errors:
                last_error = "; ".join(evidence_errors)
                retry_reason = last_error
                continue

            return parsed

        raise ValueError(
            f"Assessment pass rejected after {self.max_evidence_retries + 1} attempts: {last_error}"
        )

    def _aggregate_passes(
        self,
        passes: list[AssessmentResult],
        *,
        injection_flags: list[str],
    ) -> AssessmentResult:
        # Collect per-criterion across passes
        by_criterion: dict[str, list[CriterionScore]] = {}
        criterion_order: list[str] = []
        for p in passes:
            for c in p.criteria:
                if c.id not in by_criterion:
                    by_criterion[c.id] = []
                    criterion_order.append(c.id)
                by_criterion[c.id].append(c)

        aggregated_criteria: list[CriterionScore] = []
        max_score_spread = 0.0
        for cid in criterion_order:
            items = by_criterion[cid]
            scores = [item.score for item in items]
            levels = [item.level for item in items]
            spread = max(scores) - min(scores)
            max_score_spread = max(max_score_spread, spread)

            # Deduplicate verified evidence while preserving order
            seen_quotes: set[str] = set()
            merged_evidence: list[EvidenceItem] = []
            for item in items:
                for ev in item.evidence:
                    key = ev.quote.lower()
                    if key not in seen_quotes:
                        seen_quotes.add(key)
                        merged_evidence.append(ev)

            aggregated_criteria.append(
                CriterionScore(
                    id=cid,
                    level=_aggregate_cefr_levels(levels),
                    score=round(float(statistics.median(scores)), 1),
                    evidence=merged_evidence,
                    advice=items[0].advice,
                )
            )

        overall_levels = [p.overall.level for p in passes]
        overall_level = _aggregate_cefr_levels(overall_levels)
        level_nums = [CEFR_TO_INT[lv] for lv in overall_levels]
        band_spread = max(level_nums) - min(level_nums)

        base_conf = float(statistics.median(p.overall.confidence for p in passes))
        # Penalize confidence proportionally to inter-pass disagreement
        agreement_penalty = min(0.5, band_spread * 0.2 + (max_score_spread / 100.0) * 0.5)
        final_conf = round(max(0.1, min(1.0, base_conf - agreement_penalty)), 2)

        flags: list[str] = sorted(
            {flag for p in passes for flag in p.flags} | set(injection_flags)
        )
        high_disagreement = (
            band_spread > self.disagreement_band_threshold
            or max_score_spread >= self.disagreement_score_threshold
        )
        low_confidence = (
            high_disagreement
            or final_conf < self.min_confidence_threshold
            or "low_confidence" in flags
        )
        needs_human_review = low_confidence or bool(injection_flags)
        if low_confidence and "low_confidence" not in flags:
            flags.append("low_confidence")
        if needs_human_review and "human_review_queued" not in flags:
            flags.append("human_review_queued")

        anchor = passes[0]
        return AssessmentResult(
            task_id=anchor.task_id,
            rubric_version=anchor.rubric_version,
            model_version=anchor.model_version,
            criteria=aggregated_criteria,
            overall=OverallAssessment(
                level=overall_level,
                confidence=final_conf,
                confidence_interval=_confidence_interval_label(overall_levels, overall_level),
            ),
            flags=flags,
            corrected_version=anchor.corrected_version,
            next_steps=anchor.next_steps,
            disclaimer=OFFICIAL_DISCLAIMER,
            needs_human_review=needs_human_review,
            pass_disagreement=round(max_score_spread, 2),
        )

    async def assess(
        self,
        *,
        task_id: str,
        rubric_id: str,
        transcript: VerbatimTranscript | str,
        audio_bytes: bytes | None = None,
        session_id: str | None = None,
        trace_id: str | None = None,
    ) -> AssessmentResult:
        """Run full 3-pass CEFR assessment with evidence validation, prosody, and pronunciation."""
        rubric = load_rubric(rubric_id)

        if isinstance(transcript, str):
            transcript_obj = VerbatimTranscript(
                text=transcript,
                language="de",
                words=[],
                duration_sec=0.0,
                provider="text_input",
                verbatim_mode=True,
            )
            prosody: ProsodyFeatures | None = None
        else:
            transcript_obj = transcript
            prosody = extract_prosody_features(transcript_obj)

        # Prompt injection detection & neutralization (TZ 4.5)
        injection = detect_prompt_injection(transcript_obj.text)
        injection_flags: list[str] = []
        if injection.detected:
            injection_flags.append("prompt_injection_attempt")
        safe_text = injection.sanitized_text

        # Separate dedicated pronunciation provider for speaking tasks with audio
        pronunciation = None
        if audio_bytes is not None and rubric.get("skill") == "sprechen":
            pronunciation = await self.gateway.evaluate_pronunciation(
                audio_bytes,
                reference_text=safe_text,
                language="de-DE",
                session_id=session_id,
                trace_id=trace_id,
            )

        # 3 independent scoring passes with slight temperature jitter for stability check
        temperatures = [0.1, 0.2, 0.3]
        pass_results: list[AssessmentResult] = []
        for idx in range(self.num_passes):
            temp = temperatures[idx % len(temperatures)]
            res = await self._run_single_pass(
                task_id=task_id,
                rubric=rubric,
                transcript_text=safe_text,
                prosody=prosody,
                temperature=temp,
                session_id=session_id,
                trace_id=f"{trace_id or task_id}-p{idx + 1}",
            )
            pass_results.append(res)

        final = self._aggregate_passes(pass_results, injection_flags=injection_flags)
        return final.model_copy(
            update={
                "prosody": prosody,
                "pronunciation": pronunciation,
            }
        )
