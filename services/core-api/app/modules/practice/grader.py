"""Deterministic auto-grader for Lesen & Hören tasks (TZ Section 3.3).

Supports:
- multiple_choice
- matching
- true_false
- fill_in_the_blank
Returns per-question feedback with grammar/vocabulary explanations and weak skill tags.
"""

from __future__ import annotations

from typing import Any


def _normalize_text(val: Any) -> str:
    return str(val).strip().lower()


def grade_objective_answers(
    answer_key_json: dict[str, Any],
    user_answers: dict[str, Any],
) -> dict[str, Any]:
    """Grade objective Lesen/Hören responses against structured answer keys."""
    questions: list[dict[str, Any]] = answer_key_json.get("questions", [])
    total_points = 0.0
    earned_points = 0.0
    item_results: list[dict[str, Any]] = []
    weak_skills: set[str] = set()

    for q in questions:
        qid = str(q["id"])
        qtype = q["type"]
        points = float(q.get("points", 1.0))
        expected = q["correct_answer"]
        submitted = user_answers.get(qid)
        total_points += points

        is_correct = False
        partial_points = 0.0

        if submitted is not None:
            if qtype == "multiple_choice":
                is_correct = _normalize_text(submitted) == _normalize_text(expected)
                partial_points = points if is_correct else 0.0

            elif qtype == "true_false":
                if isinstance(expected, bool):
                    if isinstance(submitted, bool):
                        is_correct = submitted is expected
                    else:
                        is_correct = _normalize_text(submitted) in (
                            {"true", "richtig", "1", "yes"} if expected else {"false", "falsch", "0", "no"}
                        )
                else:
                    is_correct = _normalize_text(submitted) == _normalize_text(expected)
                partial_points = points if is_correct else 0.0

            elif qtype == "fill_in_the_blank":
                accepted = expected if isinstance(expected, list) else [expected]
                norm_sub = _normalize_text(submitted)
                is_correct = any(norm_sub == _normalize_text(ans) for ans in accepted)
                partial_points = points if is_correct else 0.0

            elif qtype == "matching":
                if isinstance(expected, dict) and isinstance(submitted, dict) and expected:
                    matched = sum(
                        1
                        for k, v in expected.items()
                        if _normalize_text(submitted.get(k, "")) == _normalize_text(v)
                    )
                    ratio = matched / len(expected)
                    partial_points = round(points * ratio, 2)
                    is_correct = matched == len(expected)

        earned_points += partial_points
        if not is_correct:
            for tag in q.get("skill_tags", []):
                weak_skills.add(tag)

        item_results.append(
            {
                "question_id": qid,
                "type": qtype,
                "submitted": submitted,
                "correct_answer": expected,
                "is_correct": is_correct,
                "earned_points": partial_points,
                "max_points": points,
                "grammar_explanation_uz": q.get("explanation_uz", ""),
                "grammar_explanation_de": q.get("explanation_de", ""),
                "vocab_notes": q.get("vocab_notes", []),
            }
        )

    percent = round((earned_points / total_points) * 100.0, 2) if total_points > 0 else 0.0
    return {
        "earned_points": round(earned_points, 2),
        "max_points": round(total_points, 2),
        "percent": percent,
        "items": item_results,
        "weak_skills": sorted(weak_skills),
    }
