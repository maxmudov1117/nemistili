"""Celery tasks for asynchronous AI Gateway scoring with clean standalone fallback."""

from __future__ import annotations

from typing import Any

import httpx

from app.celery_app import celery_app
from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("sprachwerk.assessment.tasks")


def heuristic_german_scoring(module_code: str, content_text: str) -> dict[str, Any]:
    """Deterministic fallback rubric scorer when AI Gateway is unavailable/standalone."""
    words = [w for w in content_text.strip().split() if w]
    word_count = len(words)
    lowered = content_text.lower()

    # Check common German B1/B2 structural markers
    has_connectors = any(
        conn in lowered for conn in ["weil", "obwohl", "deshalb", "außerdem", "trotzdem", "jedoch", "dass"]
    )
    has_perfekt = any(aux in lowered for aux in ["habe ", "bin ", "haben ", "sind "])
    has_polite = any(pol in lowered for pol in ["sehr geehrte", "mit freundlichen grüßen", "viele grüße", "könnten sie"])

    task_completion = min(25.0, 12.0 + (word_count / 12.0))
    coherence = 21.0 if has_connectors else 15.0
    vocabulary = min(25.0, 13.0 + (len(set(w.lower() for w in words)) / 8.0))
    grammar = 20.0 if (has_perfekt and has_connectors) else 15.5
    if has_polite:
        task_completion = min(25.0, task_completion + 2.0)

    overall = round(min(100.0, task_completion + coherence + vocabulary + grammar), 1)
    if overall >= 85:
        cefr = "B2"
    elif overall >= 65:
        cefr = "B1"
    elif overall >= 45:
        cefr = "A2"
    else:
        cefr = "A1"

    weak_skills: list[str] = []
    if not has_connectors:
        weak_skills.append("bog'lovchilar (weil/obwohl/deshalb)")
    if not has_perfekt:
        weak_skills.append("Perfekt zamoni")
    if word_count < 60:
        weak_skills.append("fikrni kengaytirish va dalillash")
    if module_code == "sprechen" and not has_polite:
        weak_skills.append("taklif/rozilik berish iboralari")

    return {
        "source": "fallback",
        "model_version": "sprachwerk-heuristic-v1",
        "prompt_version": "v1.0",
        "overall_score": overall,
        "max_score": 100.0,
        "estimated_cefr": cefr,
        "confidence": 0.72,
        "needs_human_review": overall < 50.0 or word_count < 25,
        "criteria_scores": {
            "aufgabenbewaeltigung": round(task_completion, 1),
            "kohaerenz": round(coherence, 1),
            "wortschatz": round(vocabulary, 1),
            "grammatik": round(grammar, 1),
        },
        "feedback_uz": (
            f"Matn/nutq hajmi: {word_count} so'z. Taxminiy daraja: {cefr}. "
            + (
                f"Kuchaytirish kerak bo'lgan jihatlar: {', '.join(weak_skills)}."
                if weak_skills
                else "Tuzilma va bog'lovchilar yaxshi qo'llanilgan."
            )
        ),
        "feedback_de": (
            f"Wortanzahl: {word_count}. Geschätztes Niveau: {cefr}. "
            "Achten Sie auf abwechslungsreiche Konnektoren und präzise Verbstellung."
        ),
        "weak_skills": weak_skills,
    }


def call_ai_gateway_sync(module_code: str, content_text: str, prompt_version: str = "v1.0") -> dict[str, Any]:
    """Call `ai-gateway` synchronously (used inside Celery workers) with fallback."""
    settings = get_settings()
    try:
        with httpx.Client(timeout=settings.AI_GATEWAY_TIMEOUT_SECONDS) as client:
            resp = client.post(
                f"{settings.AI_GATEWAY_URL}/v1/evaluate/{module_code}",
                headers={"X-API-Key": settings.AI_GATEWAY_API_KEY},
                json={"content": content_text, "prompt_version": prompt_version},
            )
            if resp.status_code == 200:
                data = resp.json()
                data.setdefault("source", "ai_gateway")
                return data
    except Exception as exc:
        logger.warning("AI Gateway unavailable, using standalone fallback scorer", extra={"error": str(exc)})

    result = heuristic_german_scoring(module_code, content_text)
    result["prompt_version"] = prompt_version
    return result


@celery_app.task(name="assessment.score_submission", bind=True, max_retries=2)
def score_submission_task(self, module_code: str, content_text: str, prompt_version: str = "v1.0") -> dict[str, Any]:
    """Celery task that invokes AI Gateway and returns structured rubric evaluation."""
    return call_ai_gateway_sync(module_code=module_code, content_text=content_text, prompt_version=prompt_version)
