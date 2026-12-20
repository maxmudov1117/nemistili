"""Tests for calibration (QWK, bias audit, drift, regression gate) and M0 STT eval (WER, EPR)."""

from __future__ import annotations

import pytest

from ai_gateway.benchmarks.stt_eval import (
    STTBenchmarkSample,
    benchmark_stt_provider,
    compute_error_preservation_rate,
    compute_wer,
)
from ai_gateway.calibration import (
    CalibrationRecord,
    check_weekly_drift,
    compute_band_agreement,
    compute_qwk,
    regression_gate,
    run_bias_audit,
)
from ai_gateway.providers.mock import MockSTTProvider


def test_qwk_and_band_agreement() -> None:
    y_true = ["A1", "A2", "B1", "B2", "C1", "B1", "B2"]
    assert compute_qwk(y_true, y_true) == 1.0

    y_close = ["A1", "A2", "B1", "B2", "B2", "B1", "B2"]
    qwk = compute_qwk(y_true, y_close)
    assert qwk >= 0.90

    agr = compute_band_agreement(y_true, y_close)
    assert agr["exact_agreement"] == pytest.approx(6 / 7, abs=0.001)
    assert agr["within_one_band"] == 1.0

    # Inverted predictions yield negative QWK
    y_inv = ["C1", "B2", "B1", "A2", "A1", "B1", "A2"]
    assert compute_qwk(y_true, y_inv) < 0.0


def test_bias_audit_detects_l1_accent_disparity() -> None:
    # Balanced fair set passes
    fair_records = [
        CalibrationRecord(sample_id="u1", human_level="B1", predicted_level="B1", l1_language="uz", gender="female", age_group="16-24"),
        CalibrationRecord(sample_id="u2", human_level="B2", predicted_level="B2", l1_language="uz", gender="male", age_group="25-34"),
        CalibrationRecord(sample_id="r1", human_level="B1", predicted_level="B1", l1_language="ru", gender="female", age_group="16-24"),
        CalibrationRecord(sample_id="r2", human_level="B2", predicted_level="B2", l1_language="ru", gender="male", age_group="25-34"),
    ]
    fair_report = run_bias_audit(fair_records)
    assert fair_report.passed is True
    assert fair_report.overall_qwk == 1.0

    # Biased set penalizing Uzbek L1 speakers by 1 CEFR band fails bias audit
    biased_records = [
        CalibrationRecord(sample_id="u1", human_level="B1", predicted_level="A2", l1_language="uz", gender="female", age_group="16-24"),
        CalibrationRecord(sample_id="u2", human_level="B2", predicted_level="B1", l1_language="uz", gender="male", age_group="25-34"),
        CalibrationRecord(sample_id="r1", human_level="B1", predicted_level="B1", l1_language="ru", gender="female", age_group="16-24"),
        CalibrationRecord(sample_id="r2", human_level="B2", predicted_level="B2", l1_language="ru", gender="male", age_group="25-34"),
    ]
    biased_report = run_bias_audit(biased_records)
    assert biased_report.passed is False
    assert any("l1_language" in msg for msg in biased_report.flagged_disparities)


def test_weekly_drift_and_regression_gate() -> None:
    stable = check_weekly_drift(
        baseline_scores=[72.0, 74.0, 75.0, 71.0],
        current_scores=[73.0, 74.0, 72.0, 74.0],
        baseline_low_conf_rate=0.06,
        current_low_conf_rate=0.07,
    )
    assert stable.drift_detected is False

    drifted = check_weekly_drift(
        baseline_scores=[72.0, 74.0, 75.0],
        current_scores=[81.0, 82.0, 80.0],
        baseline_low_conf_rate=0.05,
        current_low_conf_rate=0.14,
    )
    assert drifted.drift_detected is True
    assert len(drifted.alerts) == 2

    assert regression_gate(qwk=0.78, previous_qwk=0.77).approved is True
    assert regression_gate(qwk=0.65, previous_qwk=0.75).approved is False
    assert regression_gate(qwk=0.72, previous_qwk=0.78).approved is False  # >0.02 drop


@pytest.mark.asyncio
async def test_stt_wer_and_error_preservation_rate() -> None:
    """Verbatim STT preserves learner errors (high EPR), while auto-correcting STT drops EPR."""
    ref_verbatim = "Ich habe gegangen nach die Schule gestern weil er krank ist gewesen."
    corrected_gold = "Ich bin in die Schule gegangen gestern weil er krank gewesen ist."

    assert compute_wer(ref_verbatim, ref_verbatim) == 0.0
    assert compute_wer("Ich gehe heute", "Ich gehe morgen") == pytest.approx(1 / 3, abs=0.001)

    verbatim_epr = compute_error_preservation_rate(ref_verbatim, corrected_gold, ref_verbatim)
    autocorr_epr = compute_error_preservation_rate(ref_verbatim, corrected_gold, corrected_gold)
    assert verbatim_epr.error_preservation_rate == 1.0
    assert autocorr_epr.error_preservation_rate == 0.0
    assert autocorr_epr.auto_corrected_errors == autocorr_epr.total_learner_errors

    dataset = [
        STTBenchmarkSample(
            sample_id="uz_001",
            l1_language="uz",
            audio_bytes=f"MOCK_AUDIO:{ref_verbatim}".encode("utf-8"),
            reference_verbatim=ref_verbatim,
            corrected_gold=corrected_gold,
        ),
        STTBenchmarkSample(
            sample_id="ru_001",
            l1_language="ru",
            audio_bytes=b"MOCK_AUDIO:Danach wir haben zusammen Deutsch gelernt.",
            reference_verbatim="Danach wir haben zusammen Deutsch gelernt.",
            corrected_gold="Danach haben wir zusammen Deutsch gelernt.",
        ),
    ]

    stt = MockSTTProvider()
    report_verbatim = await benchmark_stt_provider(stt, dataset, preserve_errors=True)
    report_autocorr = await benchmark_stt_provider(stt, dataset, preserve_errors=False)

    assert report_verbatim.mean_wer == 0.0
    assert report_verbatim.error_preservation_rate == 1.0
    assert "uz" in report_verbatim.by_l1_epr and "ru" in report_verbatim.by_l1_epr

    # Auto-correcting mode destroys learner error signal (EPR drops drastically)
    assert report_autocorr.error_preservation_rate < 0.3
    assert report_autocorr.auto_corrected_errors > 0
