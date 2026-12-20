"""Benchmark utilities for Sprachwerk AI Gateway (M0 STT fidelity)."""

from ai_gateway.benchmarks.stt_eval import (
    ErrorPreservationMetrics,
    STTBenchmarkReport,
    STTBenchmarkSample,
    benchmark_stt_provider,
    compute_error_preservation_rate,
    compute_wer,
)

__all__ = [
    "ErrorPreservationMetrics",
    "STTBenchmarkReport",
    "STTBenchmarkSample",
    "benchmark_stt_provider",
    "compute_error_preservation_rate",
    "compute_wer",
]
