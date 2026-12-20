"""Zero-crash OpenTelemetry OTLP instrumentation helper for Sprachwerk Core API.

Exports traces and metrics to ``OTEL_EXPORTER_OTLP_ENDPOINT`` when
``opentelemetry-sdk`` and an OTLP exporter package are installed.
Gracefully no-ops in unit tests or when OpenTelemetry packages are absent.
"""

from __future__ import annotations

import logging
import os
from contextlib import contextmanager
from typing import Any, Iterator

logger = logging.getLogger("sprachwerk.telemetry")

_initialized: bool = False
_tracer_provider: Any = None
_meter_provider: Any = None


class _NoOpSpan:
    """Lightweight no-op span returned when OTel SDK is unavailable or disabled."""

    def set_attribute(self, _key: str, _value: Any) -> None:
        return None

    def record_exception(self, _exc: BaseException) -> None:
        return None

    def set_status(self, *_args: Any, **_kwargs: Any) -> None:
        return None


class _NoOpTracer:
    """Lightweight no-op tracer returned when OTel SDK is unavailable or disabled."""

    @contextmanager
    def start_as_current_span(self, _name: str, **_kwargs: Any) -> Iterator[_NoOpSpan]:
        yield _NoOpSpan()


_NOOP_TRACER = _NoOpTracer()


def init_telemetry(
    app: Any = None,
    *,
    service_name: str | None = None,
    endpoint: str | None = None,
    environment: str | None = None,
) -> bool:
    """Configure OTLP trace & metric exporters if opentelemetry-sdk is installed.

    Returns ``True`` when OTLP export is active, ``False`` on graceful no-op.
    """
    global _initialized, _tracer_provider, _meter_provider

    if _initialized:
        return True

    env = (environment or os.getenv("APP_ENV", "development")).lower()
    if env == "test" or os.getenv("PYTEST_CURRENT_TEST"):
        return False

    target_endpoint = (
        endpoint if endpoint is not None else os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "")
    ).strip()
    if not target_endpoint:
        return False

    svc_name = (service_name or os.getenv("OTEL_SERVICE_NAME") or "sprachwerk-core-api").strip()

    try:
        from opentelemetry import metrics as otel_metrics
        from opentelemetry import trace as otel_trace
        from opentelemetry.sdk.metrics import MeterProvider
        from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor
    except ImportError:
        logger.debug("opentelemetry-sdk not installed; Core API OTLP export disabled (no-op)")
        return False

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
        logger.debug("opentelemetry OTLP exporter not installed; Core API OTLP export disabled (no-op)")
        return False
    except Exception as exc:
        logger.warning("Failed to initialize Core API OTLP exporters: %s", exc)
        return False

    try:
        resource = Resource.create(
            {
                "service.name": svc_name,
                "deployment.environment": env,
            }
        )
        tracer_provider = TracerProvider(resource=resource)
        tracer_provider.add_span_processor(BatchSpanProcessor(span_exporter))
        otel_trace.set_tracer_provider(tracer_provider)

        metric_reader = PeriodicExportingMetricReader(metric_exporter, export_interval_millis=15000)
        meter_provider = MeterProvider(resource=resource, metric_readers=[metric_reader])
        otel_metrics.set_meter_provider(meter_provider)

        if app is not None:
            try:
                from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

                FastAPIInstrumentor.instrument_app(app, excluded_urls="health,metrics")
            except ImportError:
                pass
            except Exception as exc:
                logger.debug("FastAPI OTel auto-instrumentation skipped: %s", exc)

        _tracer_provider = tracer_provider
        _meter_provider = meter_provider
        _initialized = True
        logger.info("OpenTelemetry OTLP exporter enabled for %s -> %s", svc_name, target_endpoint)
        return True
    except Exception as exc:
        logger.warning("OpenTelemetry initialization failed gracefully (no-op): %s", exc)
        return False


def get_tracer(name: str = "sprachwerk.core_api") -> Any:
    """Return an active OpenTelemetry tracer or a zero-overhead no-op tracer."""
    if not _initialized:
        return _NOOP_TRACER
    try:
        from opentelemetry import trace as otel_trace

        return otel_trace.get_tracer(name)
    except Exception:
        return _NOOP_TRACER


def attach_trace_id(trace_id: str) -> None:
    """Attach the application X-Trace-Id to the active OTel span, if any."""
    if not _initialized:
        return
    try:
        from opentelemetry import trace as otel_trace

        span = otel_trace.get_current_span()
        if span is not None and span.is_recording():
            span.set_attribute("sprachwerk.trace_id", trace_id)
    except Exception:
        return


def shutdown_telemetry() -> None:
    """Flush and shut down OpenTelemetry providers cleanly."""
    global _initialized, _tracer_provider, _meter_provider
    if not _initialized:
        return
    _initialized = False
    for provider in (_tracer_provider, _meter_provider):
        if provider is not None:
            try:
                provider.shutdown()
            except Exception:
                pass
    _tracer_provider = None
    _meter_provider = None
