"""M0 STT Benchmark: WER and Error Preservation Rate (EPR) on learner German speech (TZ 4.3)."""

from __future__ import annotations

import difflib
import re
from collections import defaultdict
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ai_gateway.providers.base import STTProvider


def _normalize_words(text: str) -> list[str]:
    lowered = text.lower()
    cleaned = re.sub(r"[^\w\säöüß]", " ", lowered)
    return [w for w in cleaned.split() if w]


def compute_wer(reference: str, hypothesis: str) -> float:
    """Compute Word Error Rate (WER) via Levenshtein distance over normalized words."""
    ref_words = _normalize_words(reference)
    hyp_words = _normalize_words(hypothesis)
    if not ref_words:
        return 0.0 if not hyp_words else 1.0

    rows = len(ref_words) + 1
    cols = len(hyp_words) + 1
    dp = [[0] * cols for _ in range(rows)]
    for i in range(rows):
        dp[i][0] = i
    for j in range(cols):
        dp[0][j] = j

    for i in range(1, rows):
        for j in range(1, cols):
            cost = 0 if ref_words[i - 1] == hyp_words[j - 1] else 1
            dp[i][j] = min(
                dp[i - 1][j] + 1,      # deletion
                dp[i][j - 1] + 1,      # insertion
                dp[i - 1][j - 1] + cost,  # substitution
            )

    return round(dp[-1][-1] / float(len(ref_words)), 4)


class ErrorPreservationMetrics(BaseModel):
    """Measures how faithfully STT preserves authentic learner grammar errors vs auto-correcting."""

    model_config = ConfigDict(extra="forbid")

    total_learner_errors: int = Field(..., ge=0)
    preserved_errors: int = Field(..., ge=0)
    auto_corrected_errors: int = Field(..., ge=0)
    error_preservation_rate: float = Field(..., ge=0.0, le=1.0)


def compute_error_preservation_rate(
    reference_verbatim: str,
    corrected_gold: str,
    hypothesis: str,
) -> ErrorPreservationMetrics:
    """Compute Error Preservation Rate (EPR) on a single utterance.

    Authentic learner errors are spans where `reference_verbatim` differs from
    grammatically `corrected_gold`. For each authentic error span, we check whether
    the STT `hypothesis` preserved the learner's actual erroneous words or silently
    auto-corrected them to the `corrected_gold` form.
    """
    ref_w = _normalize_words(reference_verbatim)
    cor_w = _normalize_words(corrected_gold)
    hyp_str = " ".join(_normalize_words(hypothesis))

    matcher = difflib.SequenceMatcher(None, ref_w, cor_w)
    total_errors = 0
    preserved = 0
    auto_corrected = 0

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            continue
        err_span = " ".join(ref_w[i1:i2]).strip()
        cor_span = " ".join(cor_w[j1:j2]).strip()
        if not err_span:
            # Pure omission or word-order shift: check contextual span in hypothesis
            if cor_span:
                total_errors += 1
                ctx_start = max(0, j1 - 1)
                ctx_end = min(len(cor_w), j2 + 1)
                cor_ctx = " ".join(cor_w[ctx_start:ctx_end]).strip()
                if cor_ctx in hyp_str:
                    auto_corrected += 1
                else:
                    preserved += 1
            continue

        total_errors += 1
        err_ctx = " ".join(ref_w[max(0, i1 - 1):min(len(ref_w), i2 + 1)]).strip()
        cor_ctx = (
            " ".join(cor_w[max(0, j1 - 1):min(len(cor_w), j2 + 1)]).strip()
            if cor_span
            else ""
        )
        if err_ctx in hyp_str:
            preserved += 1
        elif cor_ctx and cor_ctx in hyp_str:
            auto_corrected += 1
        elif cor_span and err_span in hyp_str and cor_span not in hyp_str:
            preserved += 1
        elif cor_span and cor_span in hyp_str:
            auto_corrected += 1
        elif not cor_span:
            auto_corrected += 1

    epr = 1.0 if total_errors == 0 else round(preserved / float(total_errors), 4)
    return ErrorPreservationMetrics(
        total_learner_errors=total_errors,
        preserved_errors=preserved,
        auto_corrected_errors=auto_corrected,
        error_preservation_rate=epr,
    )


class STTBenchmarkSample(BaseModel):
    """Single M0 learner-speech benchmark utterance."""

    model_config = ConfigDict(extra="forbid")

    sample_id: str
    l1_language: Literal["uz", "ru", "other"] = "uz"
    audio_bytes: bytes
    reference_verbatim: str
    corrected_gold: str


class STTBenchmarkReport(BaseModel):
    """Aggregated M0 STT benchmark report across Uzbek/Russian L1 learner utterances."""

    model_config = ConfigDict(extra="forbid")

    provider: str
    preserve_errors_flag: bool
    sample_count: int
    mean_wer: float
    error_preservation_rate: float
    total_learner_errors: int
    preserved_errors: int
    auto_corrected_errors: int
    by_l1_wer: dict[str, float] = Field(default_factory=dict)
    by_l1_epr: dict[str, float] = Field(default_factory=dict)


async def benchmark_stt_provider(
    provider: STTProvider,
    dataset: list[STTBenchmarkSample],
    *,
    preserve_errors: bool = True,
) -> STTBenchmarkReport:
    """Run M0 benchmark computing WER and Error Preservation Rate across a learner dataset."""
    if not dataset:
        raise ValueError("STT benchmark dataset must not be empty")

    wers: list[float] = []
    total_err = 0
    total_pres = 0
    total_autocorr = 0

    l1_wers: dict[str, list[float]] = defaultdict(list)
    l1_err: dict[str, int] = defaultdict(int)
    l1_pres: dict[str, int] = defaultdict(int)

    for sample in dataset:
        transcript = await provider.transcribe(
            sample.audio_bytes,
            language="de",
            preserve_errors=preserve_errors,
        )
        wer = compute_wer(sample.reference_verbatim, transcript.text)
        epr_m = compute_error_preservation_rate(
            sample.reference_verbatim,
            sample.corrected_gold,
            transcript.text,
        )
        wers.append(wer)
        total_err += epr_m.total_learner_errors
        total_pres += epr_m.preserved_errors
        total_autocorr += epr_m.auto_corrected_errors

        l1_wers[sample.l1_language].append(wer)
        l1_err[sample.l1_language] += epr_m.total_learner_errors
        l1_pres[sample.l1_language] += epr_m.preserved_errors

    overall_epr = 1.0 if total_err == 0 else round(total_pres / float(total_err), 4)
    by_l1_wer = {k: round(sum(v) / len(v), 4) for k, v in sorted(l1_wers.items())}
    by_l1_epr = {
        k: (1.0 if l1_err[k] == 0 else round(l1_pres[k] / float(l1_err[k]), 4))
        for k in sorted(l1_wers.keys())
    }

    return STTBenchmarkReport(
        provider=provider.name,
        preserve_errors_flag=preserve_errors,
        sample_count=len(dataset),
        mean_wer=round(sum(wers) / len(wers), 4),
        error_preservation_rate=overall_epr,
        total_learner_errors=total_err,
        preserved_errors=total_pres,
        auto_corrected_errors=total_autocorr,
        by_l1_wer=by_l1_wer,
        by_l1_epr=by_l1_epr,
    )
