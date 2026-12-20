"""Versioned prompts and prompt-injection defense utilities."""

from ai_gateway.prompts.injection import (
    InjectionCheckResult,
    detect_prompt_injection,
    isolate_learner_data,
)
from ai_gateway.prompts.registry import (
    PromptTemplate,
    build_assessment_messages,
    build_audio_second_opinion_prompt,
    build_examiner_messages,
    get_prompt_template,
)

__all__ = [
    "InjectionCheckResult",
    "detect_prompt_injection",
    "isolate_learner_data",
    "PromptTemplate",
    "build_assessment_messages",
    "build_audio_second_opinion_prompt",
    "build_examiner_messages",
    "get_prompt_template",
]
