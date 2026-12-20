from __future__ import annotations

import logging
import os
import time
import uuid
from contextlib import contextmanager
from dataclasses import dataclass, field
from threading import Lock
from typing import Any, Iterator

logger = logging.getLogger(__name__)


class _OTelBridge:
    """Zero-crash OpenTelemetry OTLP exporter bridge for spans and metrics.

    Activates only when ``opentelemetry-sdk`` and an OTLP exporter are installed,
    ``OTEL_EXPORTER_OTLP_ENDPOINT`` is non-empty, and the process is not running
    under pytest / test environment.
    """

    def __init__(self) -> None:
        self._enabled: bool = False
        self._tracer: Any = None
        self._tracer_provider: Any = None
        self._meter_provider: Any = None
        self._turn_latency_hist: Any = None
        self._stage_latency_hist: Any = None
        self._failover_counter: Any = None

    @property
    def enabled(self) -> bool:
        return self._enabled

    def configure(
        self,
        *,
        service_name: str = "sprachwerk-voice-gateway",
        endpoint: str | None = None,
        environment: str = "development",
    ) -> bool:
        if environment.lower() == "test" or os.getenv("PYTEST_CURRENT_TEST"):
            return False

        target_endpoint = (endpoint if endpoint is not None else os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "")).strip()
        if not target_endpoint:
            return False

        try:
            from opentelemetry import metrics as otel_metrics
            from opentelemetry import trace as otel_trace
            from opentelemetry.sdk.metrics import MeterProvider
            from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
            from opentelemetry.sdk.resources import Resource
            from opentelemetry.sdk.trace import TracerProvider
            from opentelemetry.sdk.trace.export import BatchSpanProcessor
        except ImportError:
            logger.debug("opentelemetry-sdk not installed; OTLP export disabled (no-op)")
            return False

        span_exporter = None
        metric_exporter = None
        use_http = target_endpoint.startswith("http://") and ":4318" in target_endpoint
        try:
            if use_http:
                from opentelemetry.exporter.otlp.proto.http.metric_exporter import OTLPMetricExporter
                from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

                span_exporter = OTLPSpanExporter(endpoint=f"{target_endpoint.rstrip('/')}/v1/traces")
                metric_exporter = OTLPMetricExporter(endpoint=f"{target_endpoint.rstrip('/')}/v1/metrics")
            else:
                from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
                from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter

                insecure = target_endpoint.startswith("http://") or "://" not in target_endpoint
                span_exporter = OTLPSpanExporter(endpoint=target_endpoint, insecure=insecure)
                metric_exporter = OTLPMetricExporter(endpoint=target_endpoint, insecure=insecure)
        except ImportError:
            logger.debug("opentelemetry OTLP exporter package not installed; OTLP export disabled (no-op)")
            return False
        except Exception as exc:
            logger.warning("Failed to initialize OTLP exporters (continuing without OTLP): %s", exc)
            return False

        try:
            resource = Resource.create(
                {
                    "service.name": service_name,
                    "deployment.environment": environment,
                }
            )
            tracer_provider = TracerProvider(resource=resource)
            tracer_provider.add_span_processor(BatchSpanProcessor(span_exporter))
            otel_trace.set_tracer_provider(tracer_provider)

            metric_reader = PeriodicExportingMetricReader(metric_exporter, export_interval_millis=15000)
            meter_provider = MeterProvider(resource=resource, metric_readers=[metric_reader])
            otel_metrics.set_meter_provider(meter_provider)

            meter = otel_metrics.get_meter(service_name)
            self._tracer_provider = tracer_provider
            self._meter_provider = meter_provider
            self._tracer = otel_trace.get_tracer(service_name)
            self._turn_latency_hist = meter.create_histogram(
                "voice_gateway.turn_latency_ms",
                unit="ms",
                description="End-to-end voice turn latency in milliseconds",
            )
            self._stage_latency_hist = meter.create_histogram(
                "voice_gateway.stage_latency_ms",
                unit="ms",
                description="Per-stage voice pipeline latency in milliseconds",
            )
            self._failover_counter = meter.create_counter(
                "voice_gateway.provider_failovers_total",
                description="Total AI provider failovers",
            )
            self._enabled = True
            logger.info("OpenTelemetry OTLP exporter enabled for %s -> %s", service_name, target_endpoint)
            return True
        except Exception as exc:
            logger.warning("OpenTelemetry setup failed gracefully (no-op): %s", exc)
            self._enabled = False
            return False

    def shutdown(self) -> None:
        if not self._enabled:
            return
        self._enabled = False
        for provider in (self._tracer_provider, self._meter_provider):
            if provider is not None:
                try:
                    provider.shutdown()
                except Exception:
                    pass
        self._tracer = None
        self._tracer_provider = None
        self._meter_provider = None
        self._turn_latency_hist = None
        self._stage_latency_hist = None
        self._failover_counter = None

    @contextmanager
    def start_span(self, name: str, trace_id: str, attributes: dict[str, Any]) -> Iterator[Any]:
        if not self._enabled or self._tracer is None:
            yield None
            return
        try:
            cm = self._tracer.start_as_current_span(name)
        except Exception:
            yield None
            return
        with cm as otel_span:
            try:
                otel_span.set_attribute("sprachwerk.trace_id", trace_id)
                for key, val in attributes.items():
                    if isinstance(val, (str, bool, int, float)):
                        otel_span.set_attribute(key, val)
            except Exception:
                pass
            yield otel_span

    def record_turn_latency(
        self,
        *,
        stt_final_ms: float,
        llm_ttft_ms: float,
        tts_first_chunk_ms: float,
        turn_latency_ms: float,
    ) -> None:
        if not self._enabled:
            return
        try:
            if self._turn_latency_hist is not None:
                self._turn_latency_hist.record(turn_latency_ms)
            if self._stage_latency_hist is not None:
                self._stage_latency_hist.record(stt_final_ms, {"stage": "stt"})
                self._stage_latency_hist.record(llm_ttft_ms, {"stage": "llm_ttft"})
                self._stage_latency_hist.record(tts_first_chunk_ms, {"stage": "tts_first_chunk"})
        except Exception:
            pass

    def record_failover(self, stage: str, from_provider: str, to_provider: str) -> None:
        if not self._enabled or self._failover_counter is None:
            return
        try:
            self._failover_counter.add(
                1,
                {"stage": stage, "from": from_provider, "to": to_provider},
            )
        except Exception:
            pass


_otel = _OTelBridge()


def init_otel_exporter(
    *,
    service_name: str = "sprachwerk-voice-gateway",
    endpoint: str | None = None,
    environment: str = "development",
) -> bool:
    """Initialize OTLP span/metric export if opentelemetry-sdk is installed."""
    return _otel.configure(service_name=service_name, endpoint=endpoint, environment=environment)


def shutdown_otel_exporter() -> None:
    """Flush and shut down OTLP exporters cleanly."""
    _otel.shutdown()


LATENCY_BUCKETS_MS: tuple[float, ...] = (
    100.0,
    250.0,
    400.0,
    500.0,
    1000.0,
    1500.0,
    2000.0,
    2500.0,
    4000.0,
    8000.0,
)


@dataclass
class Span:
    name: str
    trace_id: str
    span_id: str = field(default_factory=lambda: uuid.uuid4().hex[:16])
    parent_span_id: str | None = None
    start_time: float = field(default_factory=time.perf_counter)
    end_time: float | None = None
    attributes: dict[str, Any] = field(default_factory=dict)
    status: str = "OK"

    @property
    def duration_ms(self) -> float:
        end = self.end_time if self.end_time is not None else time.perf_counter()
        return round((end - self.start_time) * 1000.0, 2)

    def finish(self, status: str = "OK", **attrs: Any) -> None:
        self.end_time = time.perf_counter()
        self.status = status
        if attrs:
            self.attributes.update(attrs)

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "trace_id": self.trace_id,
            "span_id": self.span_id,
            "parent_span_id": self.parent_span_id,
            "duration_ms": self.duration_ms,
            "status": self.status,
            "attributes": dict(self.attributes),
        }


class _Histogram:
    def __init__(self, buckets: tuple[float, ...]) -> None:
        self.buckets = buckets
        self.counts = [0 for _ in buckets]
        self.inf_count = 0
        self.total_sum = 0.0

    def observe(self, value: float) -> None:
        self.total_sum += value
        self.inf_count += 1
        for idx, bound in enumerate(self.buckets):
            if value <= bound:
                self.counts[idx] += 1


class MetricsRegistry:
    """Thread-safe Prometheus + OpenTelemetry-style span collector."""

    def __init__(self) -> None:
        self._lock = Lock()
        self.reset()

    def reset(self) -> None:
        with self._lock:
            self.active_sessions: int = 0
            self.sessions_started_total: int = 0
            self.sessions_resumed_total: int = 0
            self.sessions_ended_total: dict[str, int] = {}
            self.disconnects_total: int = 0
            self.admission_rejections_total: int = 0
            self.provider_failovers_total: dict[tuple[str, str, str], int] = {}
            self.slo_violations_total: int = 0
            self.turn_latency_hist = _Histogram(LATENCY_BUCKETS_MS)
            self.stage_latency_hist: dict[str, _Histogram] = {
                "stt": _Histogram(LATENCY_BUCKETS_MS),
                "llm_ttft": _Histogram(LATENCY_BUCKETS_MS),
                "tts_first_chunk": _Histogram(LATENCY_BUCKETS_MS),
            }
            self.recent_spans: list[dict[str, Any]] = []

    def set_active_sessions(self, count: int) -> None:
        with self._lock:
            self.active_sessions = max(0, count)

    def inc_session_started(self, resumed: bool = False) -> None:
        with self._lock:
            if resumed:
                self.sessions_resumed_total += 1
            else:
                self.sessions_started_total += 1

    def inc_session_ended(self, reason: str) -> None:
        with self._lock:
            self.sessions_ended_total[reason] = self.sessions_ended_total.get(reason, 0) + 1

    def inc_disconnect(self) -> None:
        with self._lock:
            self.disconnects_total += 1

    def inc_admission_rejection(self) -> None:
        with self._lock:
            self.admission_rejections_total += 1

    def inc_provider_failover(self, stage: str, from_provider: str, to_provider: str) -> None:
        key = (stage, from_provider, to_provider)
        with self._lock:
            self.provider_failovers_total[key] = self.provider_failovers_total.get(key, 0) + 1
        _otel.record_failover(stage, from_provider, to_provider)

    def observe_turn_latency(
        self,
        *,
        stt_final_ms: float,
        llm_ttft_ms: float,
        tts_first_chunk_ms: float,
        turn_latency_ms: float,
        slo_violated: bool,
    ) -> None:
        with self._lock:
            self.stage_latency_hist["stt"].observe(stt_final_ms)
            self.stage_latency_hist["llm_ttft"].observe(llm_ttft_ms)
            self.stage_latency_hist["tts_first_chunk"].observe(tts_first_chunk_ms)
            self.turn_latency_hist.observe(turn_latency_ms)
            if slo_violated:
                self.slo_violations_total += 1
        _otel.record_turn_latency(
            stt_final_ms=stt_final_ms,
            llm_ttft_ms=llm_ttft_ms,
            tts_first_chunk_ms=tts_first_chunk_ms,
            turn_latency_ms=turn_latency_ms,
        )

    @contextmanager
    def span(
        self,
        name: str,
        trace_id: str,
        parent_span_id: str | None = None,
        **attributes: Any,
    ) -> Iterator[Span]:
        span = Span(
            name=name,
            trace_id=trace_id,
            parent_span_id=parent_span_id,
            attributes=dict(attributes),
        )
        with _otel.start_span(name, trace_id, span.attributes) as otel_span:
            try:
                yield span
            except Exception as exc:
                span.finish(status="ERROR", error=str(exc))
                if otel_span is not None:
                    try:
                        otel_span.record_exception(exc)
                    except Exception:
                        pass
                self._record_span(span)
                raise
            else:
                if span.end_time is None:
                    span.finish(status="OK")
                self._record_span(span)

    def _record_span(self, span: Span) -> None:
        with self._lock:
            self.recent_spans.append(span.to_dict())
            if len(self.recent_spans) > 250:
                self.recent_spans = self.recent_spans[-250:]

    def render_prometheus(self) -> str:
        with self._lock:
            lines: list[str] = [
                "# HELP voice_gateway_active_sessions Current number of active voice sessions",
                "# TYPE voice_gateway_active_sessions gauge",
                f"voice_gateway_active_sessions {self.active_sessions}",
                "# HELP voice_gateway_sessions_started_total Total new voice sessions started",
                "# TYPE voice_gateway_sessions_started_total counter",
                f"voice_gateway_sessions_started_total {self.sessions_started_total}",
                "# HELP voice_gateway_sessions_resumed_total Total voice sessions resumed via resume_token",
                "# TYPE voice_gateway_sessions_resumed_total counter",
                f"voice_gateway_sessions_resumed_total {self.sessions_resumed_total}",
                "# HELP voice_gateway_disconnects_total Total unexpected client disconnects",
                "# TYPE voice_gateway_disconnects_total counter",
                f"voice_gateway_disconnects_total {self.disconnects_total}",
                "# HELP voice_gateway_admission_rejections_total Total sessions queued/rejected by admission control",
                "# TYPE voice_gateway_admission_rejections_total counter",
                f"voice_gateway_admission_rejections_total {self.admission_rejections_total}",
                "# HELP voice_gateway_slo_violations_total Total turns exceeding turn latency SLO",
                "# TYPE voice_gateway_slo_violations_total counter",
                f"voice_gateway_slo_violations_total {self.slo_violations_total}",
            ]

            lines.append("# HELP voice_gateway_sessions_ended_total Total voice sessions ended by reason")
            lines.append("# TYPE voice_gateway_sessions_ended_total counter")
            for reason, count in sorted(self.sessions_ended_total.items()):
                lines.append(f'voice_gateway_sessions_ended_total{{reason="{reason}"}} {count}')

            lines.append("# HELP voice_gateway_provider_failovers_total Total AI provider failovers")
            lines.append("# TYPE voice_gateway_provider_failovers_total counter")
            for (stage, src, dst), count in sorted(self.provider_failovers_total.items()):
                lines.append(
                    f'voice_gateway_provider_failovers_total{{stage="{stage}",from="{src}",to="{dst}"}} {count}'
                )

            lines.append("# HELP voice_gateway_turn_latency_ms End-to-end turn latency in milliseconds")
            lines.append("# TYPE voice_gateway_turn_latency_ms histogram")
            for bound, count in zip(self.turn_latency_hist.buckets, self.turn_latency_hist.counts):
                lines.append(f'voice_gateway_turn_latency_ms_bucket{{le="{bound:g}"}} {count}')
            lines.append(f'voice_gateway_turn_latency_ms_bucket{{le="+Inf"}} {self.turn_latency_hist.inf_count}')
            lines.append(f"voice_gateway_turn_latency_ms_sum {self.turn_latency_hist.total_sum:.2f}")
            lines.append(f"voice_gateway_turn_latency_ms_count {self.turn_latency_hist.inf_count}")

            lines.append("# HELP voice_gateway_stage_latency_ms Per-stage pipeline latency in milliseconds")
            lines.append("# TYPE voice_gateway_stage_latency_ms histogram")
            for stage, hist in sorted(self.stage_latency_hist.items()):
                for bound, count in zip(hist.buckets, hist.counts):
                    lines.append(
                        f'voice_gateway_stage_latency_ms_bucket{{stage="{stage}",le="{bound:g}"}} {count}'
                    )
                lines.append(f'voice_gateway_stage_latency_ms_bucket{{stage="{stage}",le="+Inf"}} {hist.inf_count}')
                lines.append(f'voice_gateway_stage_latency_ms_sum{{stage="{stage}"}} {hist.total_sum:.2f}')
                lines.append(f'voice_gateway_stage_latency_ms_count{{stage="{stage}"}} {hist.inf_count}')

            return "\n".join(lines) + "\n"


metrics = MetricsRegistry()
