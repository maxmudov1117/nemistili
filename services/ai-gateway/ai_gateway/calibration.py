"""Calibration, QWK, bias auditing (L1/gender/age), drift monitoring, and release gate (TZ 4.5)."""

from __future__ import annotations

import statistics
from collections import defaultdict
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ai_gateway.schemas import CEFR_TO_INT, CEFRLevel


class CalibrationRecord(BaseModel):
    """Single gold-set evaluation sample rated by human raters and AI."""

    model_config = ConfigDict(extra="forbid")

    sample_id: str
    human_level: CEFRLevel
    predicted_level: CEFRLevel
    human_score: float | None = None
    predicted_score: float | None = None
    l1_language: Literal["uz", "ru", "other"] = "uz"
    gender: Literal["female", "male", "other"] = "female"
    age_group: Literal["16-24", "25-34", "35+"] = "16-24"
    low_confidence: bool = False


class SubgroupMetrics(BaseModel):
    """Subgroup calibration & fairness metrics."""

    model_config = ConfigDict(extra="forbid")

    group: str
    count: int
    qwk: float
    exact_agreement: float
    within_one_band: float
    mean_signed_error: float  # predicted - human in CEFR bands


class BiasAuditReport(BaseModel):
    """Bias audit sliced across L1 accent (uz/ru), gender, and age group."""

    model_config = ConfigDict(extra="forbid")

    overall_qwk: float
    by_l1: dict[str, SubgroupMetrics] = Field(default_factory=dict)
    by_gender: dict[str, SubgroupMetrics] = Field(default_factory=dict)
    by_age_group: dict[str, SubgroupMetrics] = Field(default_factory=dict)
    flagged_disparities: list[str] = Field(default_factory=list)
    passed: bool = True


class DriftReport(BaseModel):
    """Weekly score distribution & low_confidence drift monitor output."""

    model_config = ConfigDict(extra="forbid")

    baseline_mean: float
    current_mean: float
    mean_shift: float
    baseline_low_conf_rate: float
    current_low_conf_rate: float
    low_conf_rate_delta: float
    alerts: list[str] = Field(default_factory=list)
    drift_detected: bool = False


class GateDecision(BaseModel):
    """Automated regression gate result blocking production releases on metric regression."""

    model_config = ConfigDict(extra="forbid")

    approved: bool
    qwk: float
    min_qwk_threshold: float
    previous_qwk: float | None = None
    reasons: list[str] = Field(default_factory=list)


def _to_int_list(levels: list[CEFRLevel] | list[int]) -> list[int]:
    out: list[int] = []
    for item in levels:
        if isinstance(item, int):
            out.append(item)
        else:
            out.append(CEFR_TO_INT[item])
    return out


def compute_qwk(
    y_true: list[CEFRLevel] | list[int],
    y_pred: list[CEFRLevel] | list[int],
    *,
    min_rating: int = 1,
    max_rating: int = 5,
) -> float:
    """Compute Quadratic Weighted Kappa (QWK) on ordinal CEFR ratings (1..5)."""
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have equal length")
    n = len(y_true)
    if n == 0:
        raise ValueError("y_true and y_pred must not be empty")

    t_vals = _to_int_list(y_true)
    p_vals = _to_int_list(y_pred)
    num_ratings = max_rating - min_rating + 1
    if num_ratings <= 1:
        return 1.0

    # Confusion matrix O[i][j]
    observed = [[0.0] * num_ratings for _ in range(num_ratings)]
    hist_true = [0.0] * num_ratings
    hist_pred = [0.0] * num_ratings

    for t, p in zip(t_vals, p_vals):
        ti = max(0, min(num_ratings - 1, t - min_rating))
        pi = max(0, min(num_ratings - 1, p - min_rating))
        observed[ti][pi] += 1.0
        hist_true[ti] += 1.0
        hist_pred[pi] += 1.0

    denom_scale = float((num_ratings - 1) ** 2)
    numerator = 0.0
    denominator = 0.0
    for i in range(num_ratings):
        for j in range(num_ratings):
            weight = ((i - j) ** 2) / denom_scale
            expected_ij = (hist_true[i] * hist_pred[j]) / float(n)
            numerator += weight * observed[i][j]
            denominator += weight * expected_ij

    if denominator == 0.0:
        return 1.0 if numerator == 0.0 else 0.0
    return round(1.0 - (numerator / denominator), 4)


def compute_band_agreement(
    y_true: list[CEFRLevel] | list[int],
    y_pred: list[CEFRLevel] | list[int],
) -> dict[str, float]:
    """Compute exact CEFR band agreement, ±1 band agreement, and MAE."""
    if len(y_true) != len(y_pred) or not y_true:
        raise ValueError("y_true and y_pred must be non-empty and equal length")
    t_vals = _to_int_list(y_true)
    p_vals = _to_int_list(y_pred)
    n = len(t_vals)
    exact = sum(1 for t, p in zip(t_vals, p_vals) if t == p)
    within_one = sum(1 for t, p in zip(t_vals, p_vals) if abs(t - p) <= 1)
    mae = sum(abs(t - p) for t, p in zip(t_vals, p_vals)) / n
    return {
        "exact_agreement": round(exact / n, 4),
        "within_one_band": round(within_one / n, 4),
        "mae_bands": round(mae, 4),
    }


def _slice_metrics(group_name: str, subset: list[CalibrationRecord]) -> SubgroupMetrics:
    y_true = [r.human_level for r in subset]
    y_pred = [r.predicted_level for r in subset]
    agreement = compute_band_agreement(y_true, y_pred)
    diffs = [CEFR_TO_INT[r.predicted_level] - CEFR_TO_INT[r.human_level] for r in subset]
    return SubgroupMetrics(
        group=group_name,
        count=len(subset),
        qwk=compute_qwk(y_true, y_pred),
        exact_agreement=agreement["exact_agreement"],
        within_one_band=agreement["within_one_band"],
        mean_signed_error=round(sum(diffs) / len(diffs), 4),
    )


def run_bias_audit(
    records: list[CalibrationRecord],
    *,
    max_mean_error_gap: float = 0.25,
    max_qwk_gap: float = 0.12,
) -> BiasAuditReport:
    """Audit scoring fairness across L1 (uz/ru), gender, and age_group."""
    if not records:
        raise ValueError("records must not be empty")

    overall_qwk = compute_qwk(
        [r.human_level for r in records],
        [r.predicted_level for r in records],
    )
    flagged: list[str] = []

    def _audit_dimension(
        dim_name: str,
        key_fn: object,
    ) -> dict[str, SubgroupMetrics]:
        buckets: dict[str, list[CalibrationRecord]] = defaultdict(list)
        for rec in records:
            buckets[str(getattr(rec, str(key_fn)))].append(rec)
        metrics_map = {k: _slice_metrics(k, v) for k, v in sorted(buckets.items())}
        if len(metrics_map) >= 2:
            errs = [m.mean_signed_error for m in metrics_map.values()]
            qwks = [m.qwk for m in metrics_map.values()]
            err_gap = max(errs) - min(errs)
            qwk_gap = max(qwks) - min(qwks)
            if err_gap > max_mean_error_gap:
                flagged.append(
                    f"{dim_name}: mean_signed_error gap {err_gap:.3f} > {max_mean_error_gap}"
                )
            if qwk_gap > max_qwk_gap:
                flagged.append(
                    f"{dim_name}: QWK gap {qwk_gap:.3f} > {max_qwk_gap}"
                )
        return metrics_map

    by_l1 = _audit_dimension("l1_language", "l1_language")
    by_gender = _audit_dimension("gender", "gender")
    by_age = _audit_dimension("age_group", "age_group")

    return BiasAuditReport(
        overall_qwk=overall_qwk,
        by_l1=by_l1,
        by_gender=by_gender,
        by_age_group=by_age,
        flagged_disparities=flagged,
        passed=(len(flagged) == 0),
    )


def check_weekly_drift(
    *,
    baseline_scores: list[float],
    current_scores: list[float],
    baseline_low_conf_rate: float,
    current_low_conf_rate: float,
    max_mean_shift: float = 4.0,
    max_low_conf_delta: float = 0.05,
) -> DriftReport:
    """Monitor weekly score mean shift and low_confidence rate drift."""
    if not baseline_scores or not current_scores:
        raise ValueError("baseline_scores and current_scores must not be empty")

    base_mean = round(float(statistics.mean(baseline_scores)), 3)
    curr_mean = round(float(statistics.mean(current_scores)), 3)
    mean_shift = round(curr_mean - base_mean, 3)
    low_conf_delta = round(current_low_conf_rate - baseline_low_conf_rate, 4)

    alerts: list[str] = []
    if abs(mean_shift) > max_mean_shift:
        alerts.append(
            f"Mean score shifted by {mean_shift:+.2f} points (threshold ±{max_mean_shift})"
        )
    if low_conf_delta > max_low_conf_delta:
        alerts.append(
            f"low_confidence rate increased by {low_conf_delta:+.3f} (threshold +{max_low_conf_delta})"
        )

    return DriftReport(
        baseline_mean=base_mean,
        current_mean=curr_mean,
        mean_shift=mean_shift,
        baseline_low_conf_rate=round(baseline_low_conf_rate, 4),
        current_low_conf_rate=round(current_low_conf_rate, 4),
        low_conf_rate_delta=low_conf_delta,
        alerts=alerts,
        drift_detected=bool(alerts),
    )


def regression_gate(
    *,
    qwk: float,
    previous_qwk: float | None = None,
    bias_report: BiasAuditReport | None = None,
    min_qwk: float = 0.70,
    max_qwk_drop: float = 0.02,
) -> GateDecision:
    """Block production release if QWK < 0.70, regresses, or fails bias audit (TZ 4.5)."""
    reasons: list[str] = []
    if qwk < min_qwk:
        reasons.append(f"QWK {qwk:.4f} is below minimum production threshold {min_qwk:.2f}")
    if previous_qwk is not None and (previous_qwk - qwk) > max_qwk_drop:
        reasons.append(
            f"QWK regressed from {previous_qwk:.4f} to {qwk:.4f} (max drop {max_qwk_drop:.2f})"
        )
    if bias_report is not None and not bias_report.passed:
        reasons.append(
            "Bias audit failed: " + "; ".join(bias_report.flagged_disparities)
        )

    return GateDecision(
        approved=(len(reasons) == 0),
        qwk=qwk,
        min_qwk_threshold=min_qwk,
        previous_qwk=previous_qwk,
        reasons=reasons,
    )
