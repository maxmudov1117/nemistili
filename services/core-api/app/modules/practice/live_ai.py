"""Real live Gemini-powered Schreiben & Sprechen evaluation and examiner conversation."""

from __future__ import annotations

import asyncio
import base64
import json
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import get_logger, get_trace_id, mask_pii_text
from app.modules.analytics_events.schemas import AIRequestLogCreate
from app.modules.analytics_events.service import AnalyticsService
from app.modules.practice.models import LiveAttemptResult

logger = get_logger("sprachwerk.practice.live_ai")

# Fast in-memory cache backed by `practice_live_results` DB table
_live_results_cache: dict[str, dict[str, Any]] = {}

LOCALE_LANGUAGE_MAP = {
    "uz": "Uzbek (O'zbek tili, Latin script)",
    "ru": "Russian (Русский язык)",
    "de": "German (Deutsch)",
}

UZBEK_GRAMMAR_TERMINOLOGY_RULE = (
    "CRITICAL UZBEK GRAMMAR TERMINOLOGY (use these exact terms, NEVER confuse cases): "
    "Nominativ = bosh kelishik (kim? nima?); "
    "Akkusativ = tushum kelishigi (kimni? nimani? qayerga?); "
    "Dativ = jo‘nalish kelishigi (kimga? nimaga? qayerda?) — NEVER write 'o‘rin-payt kelishigi' for Dativ; "
    "Genitiv = qaratqich kelishigi (kimning? nimaning?); "
    "Possessivpronomen = egalik olmoshi (NEVER write 'olmosi')."
)

GERMAN_ERROR_AUDIT_CHECKLIST = (
    "MANDATORY GERMAN ERROR AUDIT CHECKLIST (check every single sentence carefully before scoring): "
    "1) Perfekt auxiliary verb ('haben' vs 'sein'): verbs of motion or change of state "
    "(gehen, fahren, kommen, fliegen, laufen, bleiben, werden, aufstehen, einschlafen, passieren) MUST use 'sein' "
    "(e.g., 'Ich bin gegangen/gefahren', NEVER 'Ich habe gegangen/gefahren'). "
    "2) Subordinate clause word order (weil, obwohl, dass, wenn, während, bevor, damit): conjugated verb MUST go to the very end. "
    "3) Inversion after adverbs at position 1 (dann, gestern, deshalb, trotzdem): verb stays in position 2. "
    "4) Noun gender, articles, and contractions (e.g., 'das Wetter', 'das Kino' -> 'ins Kino', NEVER 'in die Kino' or 'der Wetter'). "
    "5) Prepositions & case (e.g., 'mit' + Dativ Plural adds '-n': 'mit meinen Freunden', NEVER 'mit meine Freunde'). "
    "6) Noun capitalization and adjective/plural endings ('viele Fotos', NEVER 'viel Fotos')."
)

VALID_ISSUE_TYPES = {"grammar", "vocabulary", "pronunciation", "coherence"}
VALID_CEFR_LEVELS = {"A1", "A2", "B1", "B2", "C1"}


def _locale_label(locale: str) -> str:
    return LOCALE_LANGUAGE_MAP.get((locale or "uz").lower()[:2], LOCALE_LANGUAGE_MAP["uz"])


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


_GUEST_ANON_UUID = uuid.UUID("00000000-0000-0000-0000-000000000000")
_CARD_NUMBER_RE = re.compile(r"\b(?:\d{4}[\s\-]?){3}\d{4}\b")


def strip_prompt_pii(text: str) -> str:
    """Strip emails, phone numbers, and 16-digit card numbers before sending to external LLMs."""
    masked = mask_pii_text(text)
    masked = _CARD_NUMBER_RE.sub("[CARD_REDACTED]", masked)
    return masked


def _estimate_cost_tiyin(input_tokens: int, output_tokens: int) -> int:
    # Gemini Flash-Lite ballpark: $0.10 / 1M input, $0.40 / 1M output; 1 USD ~= 1,280,000 tiyin
    cost_usd = (input_tokens * 0.10 + output_tokens * 0.40) / 1_000_000.0
    return max(1, int(round(cost_usd * 1_280_000.0)))


async def _enforce_ai_guardrails(
    db: AsyncSession | None,
    *,
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
    skip_per_request_free_limit: bool = False,
) -> None:
    """Enforce Free-Tier Kill Switch, Freemium Daily Limit, and Daily AI Budget before calling Gemini."""
    if db is None:
        return
    from app.modules.admin_cms.service import AdminCMSService

    controls = await AdminCMSService(db).get_ai_controls()
    if controls.free_tier_kill_switch and not is_premium:
        raise AppError(
            code="AI_FREE_TIER_PAUSED",
            message="Bepul tarifda AI baholash vaqtincha to'xtatilgan. Premium tarifga o'ting yoki keyinroq urinib ko'ring.",
            status_code=429,
        )

    analytics_svc = AnalyticsService(db)
    if (
        not skip_per_request_free_limit
        and not is_premium
        and controls.free_daily_limit > 0
        and user_id is not None
        and user_id != _GUEST_ANON_UUID
    ):
        user_count = await analytics_svc.get_user_today_ai_requests(user_id)
        if user_count >= controls.free_daily_limit:
            raise AppError(
                code="AI_FREE_DAILY_LIMIT_REACHED",
                message=(
                    f"Bepul (Freemium) tarifdagi kunlik AI mashqlar limiti ({controls.free_daily_limit} ta) tugadi. "
                    "Cheksiz mashqlar uchun Standart (39 000 so'm) yoki Premium (3 oylik) tarifga o'ting."
                ),
                status_code=429,
            )

    usage = await analytics_svc.get_today_ai_usage()
    if controls.daily_budget_usd > 0 and usage["ai_cost_today_usd"] >= controls.daily_budget_usd:
        raise AppError(
            code="AI_DAILY_BUDGET_EXCEEDED",
            message="Bugungi AI xizmati limiti tugadi. Iltimos, ertaga qayta urinib ko'ring.",
            status_code=503,
        )


async def call_gemini_json(
    *,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.25,
    db: AsyncSession | None = None,
    module_code: str = "live_ai",
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
    skip_per_request_free_limit: bool = False,
) -> dict[str, Any]:
    """Call Google Gemini generateContent REST API, enforce guardrails, strip PII, and log AIRequestLog."""
    await _enforce_ai_guardrails(
        db,
        user_id=user_id,
        is_premium=is_premium,
        skip_per_request_free_limit=skip_per_request_free_limit,
    )

    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key or api_key == "your-gemini-api-key-here":
        raise AppError(
            code="GEMINI_NOT_CONFIGURED",
            message="GEMINI_API_KEY is not configured on the server.",
            status_code=503,
        )

    safe_user_prompt = strip_prompt_pii(user_prompt)
    model = (settings.GEMINI_LLM_MODEL or "gemini-3.5-flash-lite").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    payload = {
        "systemInstruction": {
            "parts": [{"text": system_prompt}],
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": safe_user_prompt}],
            }
        ],
        "generationConfig": {
            "temperature": temperature,
            "responseMimeType": "application/json",
        },
    }

    started = time.perf_counter()
    status_label = "success"
    input_tokens = max(1, (len(system_prompt) + len(safe_user_prompt)) // 4)
    output_tokens = 0

    try:
        resp = None
        last_http_exc: httpx.HTTPError | None = None
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    resp = await client.post(
                        url,
                        headers={
                            "x-goog-api-key": api_key,
                            "Content-Type": "application/json",
                        },
                        json=payload,
                    )
                if resp.status_code in {429, 503} and attempt == 0:
                    logger.warning(
                        "Gemini API transient status, retrying once",
                        extra={"status_code": resp.status_code},
                    )
                    await asyncio.sleep(1.2)
                    continue
                break
            except httpx.HTTPError as exc:
                last_http_exc = exc
                if attempt == 0:
                    logger.warning(
                        "Gemini API network error, retrying once",
                        extra={"error": str(exc)},
                    )
                    await asyncio.sleep(1.2)
                    continue
                break

        if resp is None:
            status_label = "error"
            logger.error("Gemini API network error", extra={"error": str(last_http_exc)})
            raise AppError(
                code="AI_PROVIDER_UNAVAILABLE",
                message="Unable to reach Gemini AI service.",
                status_code=502,
            ) from last_http_exc

        if resp.status_code != 200:
            status_label = "error"
            logger.error(
                "Gemini API returned non-200",
                extra={"status_code": resp.status_code, "body": resp.text[:300]},
            )
            raise AppError(
                code="AI_EVALUATION_FAILED",
                message=f"Gemini AI service returned HTTP {resp.status_code}.",
                status_code=502,
            )

        data = resp.json()
        usage_meta = data.get("usageMetadata") or {}
        if isinstance(usage_meta.get("promptTokenCount"), int):
            input_tokens = usage_meta["promptTokenCount"]
        if isinstance(usage_meta.get("candidatesTokenCount"), int):
            output_tokens = usage_meta["candidatesTokenCount"]

        try:
            candidates = data.get("candidates") or []
            parts = candidates[0]["content"]["parts"]
            raw_text = "".join(p.get("text", "") for p in parts)
            if output_tokens == 0:
                output_tokens = max(1, len(raw_text) // 4)
            parsed = json.loads(_strip_json_fences(raw_text))
            if not isinstance(parsed, dict):
                raise ValueError("Gemini response JSON root is not an object")
            return parsed
        except Exception as exc:
            status_label = "error"
            logger.error("Failed to parse Gemini JSON response", extra={"error": str(exc)})
            raise AppError(
                code="AI_INVALID_RESPONSE",
                message="Gemini returned an unparseable evaluation payload.",
                status_code=502,
            ) from exc
    finally:
        if db is not None:
            latency_ms = int(round((time.perf_counter() - started) * 1000.0))
            cost_tiyin = _estimate_cost_tiyin(input_tokens, output_tokens)
            try:
                await AnalyticsService(db).log_ai_request(
                    user_id=user_id or _GUEST_ANON_UUID,
                    data=AIRequestLogCreate(
                        trace_id=get_trace_id(),
                        module_code=module_code,
                        model_name=model,
                        prompt_version="live-v1",
                        latency_ms=latency_ms,
                        input_tokens=input_tokens,
                        output_tokens=output_tokens,
                        estimated_cost_tiyin=cost_tiyin,
                        status=status_label,
                    ),
                )
            except Exception as log_exc:
                logger.warning("Failed to persist AIRequestLog", extra={"error": str(log_exc)})


_UZ_TYPO_FIXES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(egalik\s+)olmosi\b", re.IGNORECASE), r"\1olmoshi"),
    (re.compile(r"\bolmosi\b"), "olmoshi"),
    (re.compile(r"\bOlmosi\b"), "Olmoshi"),
    (re.compile(r"Dativ\s*\(\s*o[‘'’]rin[- ]payt(?:\s+kelishigi)?\s*\)", re.IGNORECASE), "Dativ (jo‘nalish kelishigi)"),
    (re.compile(r"o[‘'’]rin[- ]payt(?:\s+kelishigi)?\s*\(\s*Dativ\s*\)", re.IGNORECASE), "jo‘nalish kelishigi (Dativ)"),
]


def _sanitize_uzbek_grammar_text(text: str) -> str:
    """Fix recurring LLM Uzbek terminology slips without touching German quotes."""
    if not text:
        return text
    cleaned = text
    for pat, repl in _UZ_TYPO_FIXES:
        cleaned = pat.sub(repl, cleaned)
    return cleaned


def _compute_score_total(criteria: list[dict[str, Any]], fallback_raw: Any) -> int:
    """Deterministically normalize scoreTotal from criteria sum so LLM arithmetic slips cannot skew grades."""
    if criteria:
        total_max = sum(int(c.get("maxScore") or 0) for c in criteria)
        if total_max > 0:
            earned = sum(int(c.get("score") or 0) for c in criteria)
            return max(0, min(100, int(round((earned / total_max) * 100.0))))
    return max(0, min(100, int(round(float(fallback_raw or 0)))))


def _sanitize_eval_payload_uz(
    criteria: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
    next_steps: list[str],
    locale: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[str]]:
    if not (locale or "uz").lower().startswith("uz"):
        return criteria, evidence, next_steps
    clean_criteria = [
        {**c, "comment": _sanitize_uzbek_grammar_text(str(c.get("comment") or ""))}
        for c in criteria
    ]
    clean_evidence = [
        {**e, "explanation": _sanitize_uzbek_grammar_text(str(e.get("explanation") or ""))}
        for e in evidence
    ]
    clean_steps = [_sanitize_uzbek_grammar_text(s) for s in next_steps]
    return clean_criteria, clean_evidence, clean_steps


def _normalize_band(value: Any, fallback: str = "B1") -> str:
    s = str(value or fallback).strip().upper()
    prefix = s[:2]
    return prefix if prefix in VALID_CEFR_LEVELS else fallback


def _normalize_criteria(raw_criteria: Any, fallback_level: str, default_names: list[str]) -> list[dict[str, Any]]:
    items = raw_criteria if isinstance(raw_criteria, list) else []
    normalized: list[dict[str, Any]] = []
    for idx, item in enumerate(items[:6]):
        if not isinstance(item, dict):
            continue
        max_score = int(item.get("maxScore") or 16)
        score = max(0, min(max_score, int(round(float(item.get("score") or 0)))))
        normalized.append(
            {
                "id": str(item.get("id") or f"CR-0{idx + 1}"),
                "nameDe": str(item.get("nameDe") or (default_names[idx] if idx < len(default_names) else f"Kriterium {idx + 1}")),
                "score": score,
                "maxScore": max_score,
                "band": _normalize_band(item.get("band"), fallback_level),
                "comment": str(item.get("comment") or ""),
            }
        )
    return normalized


def _normalize_evidence(raw_evidence: Any) -> list[dict[str, Any]]:
    items = raw_evidence if isinstance(raw_evidence, list) else []
    normalized: list[dict[str, Any]] = []
    for idx, item in enumerate(items[:10]):
        if not isinstance(item, dict):
            continue
        issue_type = str(item.get("issueType") or "grammar").lower().strip()
        if issue_type not in VALID_ISSUE_TYPES:
            issue_type = "grammar"
        t_start = max(0, int(round(float(item.get("tStart") or 0))))
        t_end = max(t_start, int(round(float(item.get("tEnd") or (t_start + 5)))))
        quote = str(item.get("quoteDe") or "").strip()
        if not quote:
            continue
        normalized.append(
            {
                "id": str(item.get("id") or f"EV-0{idx + 1}"),
                "tStart": t_start,
                "tEnd": t_end,
                "quoteDe": quote,
                "issueType": issue_type,
                "correctionDe": str(item.get("correctionDe") or quote),
                "explanation": str(item.get("explanation") or ""),
            }
        )
    return normalized


async def save_live_attempt_result(
    db: AsyncSession,
    *,
    result_id: str,
    module: str,
    target_level: str,
    locale: str,
    payload: dict[str, Any],
    user_id: uuid.UUID | None = None,
) -> None:
    _live_results_cache[result_id] = payload
    record = LiveAttemptResult(
        user_id=user_id if (user_id and user_id != _GUEST_ANON_UUID) else None,
        result_id=result_id,
        module=module,
        target_level=target_level,
        locale=locale,
        result_json=payload,
    )
    db.add(record)
    await db.flush()


async def get_live_attempt_result(db: AsyncSession, attempt_id: str) -> dict[str, Any] | None:
    cached = _live_results_cache.get(attempt_id)
    if cached is not None:
        return cached

    stmt = select(LiveAttemptResult).where(
        LiveAttemptResult.result_id == attempt_id,
        LiveAttemptResult.deleted_at.is_(None),
    )
    row = (await db.execute(stmt)).scalar_one_or_none()
    if row is None:
        return None

    _live_results_cache[attempt_id] = row.result_json
    return row.result_json


def clear_live_attempt_cache() -> None:
    _live_results_cache.clear()


async def evaluate_schreiben_live(
    db: AsyncSession,
    *,
    prompt_id: str,
    prompt_text: str,
    text: str,
    level: str,
    locale: str,
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
) -> dict[str, Any]:
    """Evaluate German Schreiben submission via real Gemini API and persist AttemptResult."""
    settings = get_settings()
    target_level = _normalize_band(level, "B1")
    lang_label = _locale_label(locale)
    words = [w for w in text.strip().split() if w]
    word_count = len(words)

    uz_rule = f" {UZBEK_GRAMMAR_TERMINOLOGY_RULE}" if (locale or "uz").lower().startswith("uz") else ""
    system_prompt = (
        "You are an expert certified CEFR German writing (Schreiben) examiner. "
        "Grade the learner's German text strictly and fairly according to CEFR standards "
        "(without claiming official Goethe/telc/ÖSD certification). "
        f"{GERMAN_ERROR_AUDIT_CHECKLIST} "
        f"Write ALL criterion comments, evidence explanations, and nextSteps in {lang_label}.{uz_rule} "
        "Keep German quotes (quoteDe), corrections (correctionDe), and correctedTextDe in natural German. "
        "Return ONLY valid JSON matching the exact schema requested."
    )

    user_prompt = f"""Evaluate this German Schreiben response for target CEFR level {target_level}.

Prompt ID: {prompt_id}
Task Prompt: {prompt_text or "(General CEFR writing task)"}
Learner Text (word count: {word_count}):
\"\"\"
{text}
\"\"\"

Return a JSON object with this EXACT structure:
{{
  "estimatedBand": "e.g. B1.1, B1.2, A2.2, B2.1",
  "scoreTotal": <integer 0..100>,
  "confidenceMargin": <integer 2..8>,
  "confidencePct": <integer 75..96>,
  "criteria": [
    {{
      "id": "CR-01",
      "nameDe": "Aufgabenerfüllung",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-02",
      "nameDe": "Kohärenz & Textaufbau",
      "score": <integer 0..16>,
      "maxScore": 16,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-03",
      "nameDe": "Wortschatz",
      "score": <integer 0..16>,
      "maxScore": 16,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-04",
      "nameDe": "Strukturen (Grammatik)",
      "score": <integer 0..16>,
      "maxScore": 16,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-05",
      "nameDe": "Orthografie & Interpunktion",
      "score": <integer 0..16>,
      "maxScore": 16,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-06",
      "nameDe": "Register & Kommunikative Gestaltung",
      "score": <integer 0..16>,
      "maxScore": 16,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }}
  ],
  "evidence": [
    {{
      "id": "EV-01",
      "tStart": 0,
      "tEnd": 10,
      "quoteDe": "<exact verbatim sentence or phrase from learner text>",
      "issueType": "grammar|vocabulary|coherence",
      "correctionDe": "<corrected natural German version>",
      "explanation": "<clear explanation in {lang_label}>"
    }}
  ],
  "correctedTextDe": "<complete improved and grammatically correct German version of the learner text>",
  "nextSteps": [
    "<actionable study step 1 in {lang_label}>",
    "<actionable study step 2 in {lang_label}>",
    "<actionable study step 3 in {lang_label}>"
  ]
}}"""

    ai_data = await call_gemini_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        db=db,
        module_code="schreiben",
        user_id=user_id,
        is_premium=is_premium,
    )

    default_criteria_names = [
        "Aufgabenerfüllung",
        "Kohärenz & Textaufbau",
        "Wortschatz",
        "Strukturen (Grammatik)",
        "Orthografie & Interpunktion",
        "Register & Kommunikative Gestaltung",
    ]
    criteria = _normalize_criteria(ai_data.get("criteria"), target_level, default_criteria_names)
    evidence = _normalize_evidence(ai_data.get("evidence"))
    score_total = _compute_score_total(criteria, ai_data.get("scoreTotal"))
    corrected_de = str(ai_data.get("correctedTextDe") or text.strip())
    next_steps = [str(s) for s in (ai_data.get("nextSteps") or []) if str(s).strip()]
    criteria, evidence, next_steps = _sanitize_eval_payload_uz(criteria, evidence, next_steps, locale)

    result_id = f"schreiben-{uuid.uuid4().hex[:12]}"
    created_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    result: dict[str, Any] = {
        "id": result_id,
        "result_id": result_id,
        "resultId": result_id,
        "module": "schreiben",
        "targetLevel": target_level,
        "estimatedBand": str(ai_data.get("estimatedBand") or f"{target_level}.1"),
        "scoreTotal": score_total,
        "confidenceMargin": max(1, min(15, int(round(float(ai_data.get("confidenceMargin") or 4))))),
        "confidencePct": max(50, min(99, int(round(float(ai_data.get("confidencePct") or 88))))),
        "createdAt": created_at,
        "durationSec": max(60, word_count * 4),
        "wordCount": word_count,
        "criteria": criteria,
        "evidence": evidence,
        "originalTextDe": text.strip(),
        "correctedTextDe": corrected_de,
        "correctedDe": corrected_de,
        "nextSteps": next_steps,
        "disclaimer_uz": settings.ASSESSMENT_DISCLAIMER_UZ,
        "disclaimer_de": settings.ASSESSMENT_DISCLAIMER_DE,
    }

    await save_live_attempt_result(
        db,
        result_id=result_id,
        module="schreiben",
        target_level=target_level,
        locale=locale,
        payload=result,
        user_id=user_id,
    )
    return result


async def reply_sprechen_live(
    *,
    level: str,
    mode: str,
    phase: str,
    history: list[dict[str, str]],
    user_text: str,
    locale: str,
    db: AsyncSession | None = None,
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
) -> dict[str, Any]:
    """Generate a live German examiner turn (and optional coaching hint in practice mode)."""
    target_level = _normalize_band(level, "B1")
    clean_mode = "exam" if (mode or "").lower() == "exam" else "practice"
    lang_label = _locale_label(locale)

    if clean_mode == "exam":
        mode_instruction = (
            "MODE = EXAM (strict formal German examiner). "
            "Do NOT give coaching hints; set `hint` to null. "
            "Respond concisely and naturally in German like a real CEFR oral examiner."
        )
    else:
        mode_instruction = (
            "MODE = PRACTICE (supportive German examiner & coach). "
            "Respond naturally in German (`examiner_text_de`) to continue the conversation, "
            f"AND provide a brief, practical `hint` in {lang_label} (1-2 sentences: either correcting a key mistake "
            "from the learner's last turn or suggesting useful German phrases/connectors for their next turn)."
        )

    system_prompt = (
        f"You are a German CEFR {target_level} Sprechen examiner conducting an interactive oral practice session. "
        f"{mode_instruction} "
        "Phases progress naturally: teil_1 -> teil_2 -> teil_3 -> closing. "
        "Keep examiner_text_de concise (2-4 natural spoken German sentences) and end with a clear question or prompt. "
        "Return ONLY valid JSON."
    )

    history_lines = []
    for turn in history[-12:]:
        role = turn.get("role", "user")
        txt = turn.get("text", "")
        history_lines.append(f"{role}: {txt}")
    history_block = "\n".join(history_lines) if history_lines else "(Conversation just started)"

    user_prompt = f"""Target CEFR Level: {target_level}
Current Phase: {phase}
Mode: {clean_mode}

Conversation History:
{history_block}

Latest Learner Utterance:
"{user_text}"

Return JSON with this exact schema:
{{
  "examiner_text_de": "<natural German examiner response>",
  "hint": { "null" if clean_mode == "exam" else f'"<concise helpful coaching hint in {lang_label} or null>"' },
  "next_phase": "teil_1|teil_2|teil_3|closing"
}}"""

    ai_data = await call_gemini_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.45,
        db=db,
        module_code="sprechen",
        user_id=user_id,
        is_premium=is_premium,
    )

    examiner_text = str(ai_data.get("examiner_text_de") or "").strip()
    if not examiner_text:
        raise AppError(
            code="AI_INVALID_RESPONSE",
            message="Gemini returned an empty examiner response.",
            status_code=502,
        )

    hint = None if clean_mode == "exam" else (str(ai_data.get("hint")).strip() if ai_data.get("hint") else None)
    next_phase = str(ai_data.get("next_phase") or phase).strip() or phase

    return {
        "examiner_text_de": examiner_text,
        "hint": hint,
        "next_phase": next_phase,
    }


async def evaluate_sprechen_live(
    db: AsyncSession,
    *,
    level: str,
    transcript: list[dict[str, Any]],
    locale: str,
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
) -> dict[str, Any]:
    """Evaluate a live Sprechen transcript via real Gemini API and persist AttemptResult."""
    settings = get_settings()
    target_level = _normalize_band(level, "B1")
    lang_label = _locale_label(locale)

    formatted_turns = []
    learner_texts = []
    max_ts = 0.0
    for turn in transcript:
        speaker = str(turn.get("speaker") or "user").strip().lower()
        txt = str(turn.get("text") or "").strip()
        ts = float(turn.get("timestamp_sec") or 0.0)
        max_ts = max(max_ts, ts)
        if not txt:
            continue
        formatted_turns.append(f"[{int(ts)}s] {speaker}: {txt}")
        if speaker in {"user", "learner", "student", "candidate"}:
            learner_texts.append(txt)

    original_text_de = " ".join(learner_texts).strip()
    if not original_text_de:
        # Fall back to all turns if speaker labels were non-standard
        original_text_de = " ".join(str(t.get("text") or "").strip() for t in transcript if t.get("text")).strip()

    transcript_block = "\n".join(formatted_turns)
    duration_sec = max(15, int(round(max_ts)) + 8)

    uz_rule = f" {UZBEK_GRAMMAR_TERMINOLOGY_RULE}" if (locale or "uz").lower().startswith("uz") else ""
    system_prompt = (
        "You are an expert certified CEFR German speaking (Sprechen) examiner. "
        "Grade the learner's real spoken transcript strictly and fairly according to CEFR standards "
        "(without claiming official Goethe/telc/ÖSD certification). "
        "CRITICAL: You only received a TEXT transcript with NO audio recording. "
        "NEVER grade, estimate, or invent a score for pronunciation or intonation (Aussprache & Intonation). "
        f"{GERMAN_ERROR_AUDIT_CHECKLIST} "
        f"Write ALL criterion comments, evidence explanations, and nextSteps in {lang_label}.{uz_rule} "
        "Keep quoteDe, correctionDe, and correctedTextDe in natural German. "
        "Use the actual timestamps from the transcript for tStart and tEnd in evidence items. "
        "Return ONLY valid JSON."
    )

    user_prompt = f"""Evaluate this German Sprechen transcript for target CEFR level {target_level}.

Transcript (with timestamps in seconds):
{transcript_block}

Return a JSON object with this EXACT structure (5 text-evaluable criteria totaling 100 points — do NOT include Aussprache & Intonation because no audio was provided):
{{
  "estimatedBand": "e.g. B1.1, B1.2, A2.2, B2.1",
  "scoreTotal": <integer 0..100>,
  "confidenceMargin": <integer 2..8>,
  "confidencePct": <integer 75..96>,
  "criteria": [
    {{
      "id": "CR-01",
      "nameDe": "Aufgabenerfüllung",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-02",
      "nameDe": "Kohärenz & Flüssigkeit",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-03",
      "nameDe": "Wortschatz",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-04",
      "nameDe": "Strukturen (Grammatik)",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }},
    {{
      "id": "CR-05",
      "nameDe": "Interaktion",
      "score": <integer 0..20>,
      "maxScore": 20,
      "band": "A1|A2|B1|B2|C1",
      "comment": "<specific feedback in {lang_label}>"
    }}
  ],
  "evidence": [
    {{
      "id": "EV-01",
      "tStart": <integer seconds matching the learner turn timestamp>,
      "tEnd": <integer seconds, tStart + 6>,
      "quoteDe": "<exact verbatim quote from the learner's spoken turn>",
      "issueType": "grammar|vocabulary|coherence",
      "correctionDe": "<corrected natural German spoken phrasing>",
      "explanation": "<clear explanation in {lang_label}>"
    }}
  ],
  "correctedTextDe": "<complete improved German version of what the learner said>",
  "nextSteps": [
    "<actionable study step 1 in {lang_label}>",
    "<actionable study step 2 in {lang_label}>",
    "<actionable study step 3 in {lang_label}>"
  ]
}}"""

    ai_data = await call_gemini_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        db=db,
        module_code="sprechen",
        user_id=user_id,
        is_premium=is_premium,
    )

    default_criteria_names = [
        "Aufgabenerfüllung",
        "Kohärenz & Flüssigkeit",
        "Wortschatz",
        "Strukturen (Grammatik)",
        "Interaktion",
    ]
    criteria = _normalize_criteria(ai_data.get("criteria"), target_level, default_criteria_names)
    evidence = _normalize_evidence(ai_data.get("evidence"))
    score_total = _compute_score_total(criteria, ai_data.get("scoreTotal"))
    corrected_de = str(ai_data.get("correctedTextDe") or original_text_de)
    next_steps = [str(s) for s in (ai_data.get("nextSteps") or []) if str(s).strip()]
    criteria, evidence, next_steps = _sanitize_eval_payload_uz(criteria, evidence, next_steps, locale)

    result_id = f"sprechen-{uuid.uuid4().hex[:12]}"
    created_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    result: dict[str, Any] = {
        "id": result_id,
        "result_id": result_id,
        "resultId": result_id,
        "module": "sprechen",
        "targetLevel": target_level,
        "estimatedBand": str(ai_data.get("estimatedBand") or f"{target_level}.1"),
        "scoreTotal": score_total,
        "confidenceMargin": max(1, min(15, int(round(float(ai_data.get("confidenceMargin") or 4))))),
        "confidencePct": max(50, min(99, int(round(float(ai_data.get("confidencePct") or 88))))),
        "createdAt": created_at,
        "durationSec": duration_sec,
        "criteria": criteria,
        "evidence": evidence,
        "originalTextDe": original_text_de,
        "correctedTextDe": corrected_de,
        "nextSteps": next_steps,
        "disclaimer_uz": settings.ASSESSMENT_DISCLAIMER_UZ,
        "disclaimer_de": settings.ASSESSMENT_DISCLAIMER_DE,
    }

    await save_live_attempt_result(
        db,
        result_id=result_id,
        module="sprechen",
        target_level=target_level,
        locale=locale,
        payload=result,
        user_id=user_id,
    )
    return result


ALLOWED_STT_MIME_TYPES = {
    "audio/webm",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/wav",
    "audio/x-wav",
    "audio/aac",
}
MAX_STT_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB


def _normalize_audio_mime(raw_mime: str | None) -> str:
    cleaned = (raw_mime or "").split(";", 1)[0].strip().lower()
    if cleaned == "audio/x-m4a" or cleaned == "audio/m4a":
        return "audio/mp4"
    if cleaned == "audio/mp3":
        return "audio/mpeg"
    if cleaned == "audio/x-wav":
        return "audio/wav"
    return cleaned


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    mime_type: str | None,
    *,
    language_hint: str = "de",
    db: AsyncSession | None = None,
    user_id: uuid.UUID | None = None,
    is_premium: bool = False,
) -> dict[str, Any]:
    """Transcribe short learner audio recorded via MediaRecorder using Gemini multimodal STT."""
    if not audio_bytes:
        raise AppError(code="STT_EMPTY_AUDIO", message="Audio fayl bo'sh.", status_code=400)
    if len(audio_bytes) > MAX_STT_AUDIO_BYTES:
        raise AppError(
            code="STT_AUDIO_TOO_LARGE",
            message="Audio hajmi 10 MB dan oshmasligi kerak.",
            status_code=413,
        )

    normalized_mime = _normalize_audio_mime(mime_type)
    if normalized_mime not in ALLOWED_STT_MIME_TYPES:
        raise AppError(
            code="STT_UNSUPPORTED_FORMAT",
            message=f"Qo'llab-quvvatlanmaydigan audio format: {normalized_mime or 'unknown'}.",
            status_code=400,
        )

    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise AppError(
            code="STT_UNAVAILABLE",
            message="Ovozni matnga o'girish xizmati hozircha sozlanmagan.",
            status_code=503,
        )

    await _enforce_ai_guardrails(
        db,
        user_id=user_id,
        is_premium=is_premium,
        skip_per_request_free_limit=True,
    )

    lang_note = (
        "German (Deutsch), keeping exact German spelling and umlauts (ä, ö, ü, ß)"
        if (language_hint or "de").lower().startswith("de")
        else "the spoken language (German, Uzbek, or Russian)"
    )
    prompt = (
        f"Transcribe this audio verbatim in {lang_note}. "
        "Return ONLY the spoken text with zero commentary, labels, or markdown."
    )

    b64_audio = base64.b64encode(audio_bytes).decode("ascii")
    model = (settings.GEMINI_LLM_MODEL or "gemini-2.5-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    t0 = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                url,
                headers={"x-goog-api-key": api_key},
                json={
                    "contents": [
                        {
                            "parts": [
                                {"text": prompt},
                                {"inlineData": {"mimeType": normalized_mime, "data": b64_audio}},
                            ]
                        }
                    ],
                    "generationConfig": {"temperature": 0.0},
                },
            )
    except httpx.HTTPError as exc:
        logger.warning("Gemini STT request failed", extra={"error": type(exc).__name__})
        raise AppError(
            code="STT_PROVIDER_ERROR",
            message="Ovozni tanishda tarmoq xatosi yuz berdi.",
            status_code=502,
        ) from exc

    if resp.status_code != 200:
        logger.warning("Gemini STT non-200 response", extra={"status_code": resp.status_code})
        raise AppError(
            code="STT_PROVIDER_ERROR",
            message="Ovozni matnga o'girib bo'lmadi.",
            status_code=502,
        )

    data = resp.json()
    candidates = data.get("candidates") or []
    parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
    transcript = "".join(str(p.get("text") or "") for p in parts).strip()

    usage = data.get("usageMetadata") or {}
    in_tok = int(usage.get("promptTokenCount") or 0)
    out_tok = int(usage.get("candidatesTokenCount") or 0)
    latency_ms = int((time.monotonic() - t0) * 1000)

    if db is not None and user_id is not None:
        try:
            await AnalyticsService(db).log_ai_request(
                user_id,
                AIRequestLogCreate(
                    trace_id=get_trace_id(),
                    module_code="stt",
                    model_name=model,
                    prompt_version="stt_v1",
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    estimated_cost_tiyin=_estimate_cost_tiyin(in_tok, out_tok),
                    latency_ms=latency_ms,
                    status="success",
                ),
            )
        except Exception as exc:
            logger.warning("Failed to record STT usage", extra={"error": type(exc).__name__})

    return {
        "transcript": transcript,
        "mime_type": normalized_mime,
        "bytes": len(audio_bytes),
    }
