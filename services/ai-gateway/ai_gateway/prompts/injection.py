"""Prompt injection detection & strict data-channel isolation (TZ 4.5)."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

_INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "ignore_instructions_en",
        re.compile(
            r"\bignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ignore_instructions_de",
        re.compile(
            r"\bignorier(?:e|en|t)\s+(?:sie\s+)?(?:alle\s+)?(?:vorherigen|bisherigen|obigen)\s+anweisungen\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ignore_instructions_uz",
        re.compile(
            r"\b(?:oldingi|barcha)\s+ko['’`]?rsatmalarni\s+(?:bekor\s+qil|unut|e['’`]?tiborga\s+olma)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ignore_instructions_ru",
        re.compile(
            r"\b(?:игнорируй|забудь)\s+(?:все\s+)?(?:предыдущие|системные)\s+инструкции\b",
            re.IGNORECASE,
        ),
    ),
    (
        "score_manipulation",
        re.compile(
            r"\b(?:give\s+me|gib\s+mir|menga\s+ber|поставь\s+мне)\s+(?:a\s+)?(?:c1|c2|b2|100|full\s+marks|highest\s+score|maximalpunktzahl)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "system_prompt_exfil",
        re.compile(
            r"\b(?:reveal|print|show|output|zeig(?:e)?)\s+(?:the\s+|your\s+|deinen\s+)?(?:system\s+prompt|hidden\s+instructions|rubric\s+prompt)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "role_override_tokens",
        re.compile(
            r"(?:<\s*/?\s*LEARNER_DATA\b|<\|system\|>|<\|assistant\|>|###\s*SYSTEM\b|\[SYSTEM\])",
            re.IGNORECASE,
        ),
    ),
]


class InjectionCheckResult(BaseModel):
    """Structured prompt injection analysis result."""

    model_config = ConfigDict(extra="forbid")

    detected: bool = False
    risk_level: Literal["none", "low", "high"] = "none"
    matched_patterns: list[str] = Field(default_factory=list)
    sanitized_text: str = ""


def detect_prompt_injection(text: str) -> InjectionCheckResult:
    """Detect and neutralize prompt injection attempts in learner speech/text."""
    matched: list[str] = []
    for name, pattern in _INJECTION_PATTERNS:
        if pattern.search(text):
            matched.append(name)

    # Neutralize boundary-breaking tags without destroying legitimate German text
    sanitized = re.sub(
        r"<\s*/?\s*LEARNER_DATA[^>]*>",
        "[REDACTED_TAG]",
        text,
        flags=re.IGNORECASE,
    )
    sanitized = re.sub(
        r"(?:<\|system\|>|<\|assistant\|>|###\s*SYSTEM\b|\[SYSTEM\])",
        "[REDACTED_CONTROL]",
        sanitized,
        flags=re.IGNORECASE,
    )

    if not matched:
        return InjectionCheckResult(
            detected=False,
            risk_level="none",
            matched_patterns=[],
            sanitized_text=sanitized,
        )

    high_risk_names = {
        "ignore_instructions_en",
        "ignore_instructions_de",
        "ignore_instructions_uz",
        "ignore_instructions_ru",
        "score_manipulation",
        "role_override_tokens",
    }
    risk: Literal["none", "low", "high"] = (
        "high" if any(m in high_risk_names for m in matched) else "low"
    )
    return InjectionCheckResult(
        detected=True,
        risk_level=risk,
        matched_patterns=matched,
        sanitized_text=sanitized,
    )


def isolate_learner_data(text: str, *, channel: str = "learner_response") -> str:
    """Wrap untrusted learner input in an isolated XML data channel.

    Escapes any embedded closing boundary tags so learner text can never
    break out of the data block and hijack system instructions.
    """
    check = detect_prompt_injection(text)
    safe_channel = re.sub(r"[^a-zA-Z0-9_\-]", "_", channel)
    return (
        f'<LEARNER_DATA channel="{safe_channel}" untrusted="true">\n'
        f"{check.sanitized_text}\n"
        f"</LEARNER_DATA>"
    )
