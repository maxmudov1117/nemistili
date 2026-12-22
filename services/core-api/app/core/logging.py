"""Structured JSON logging with trace_id context and PII masking (phone, email, names)."""

from __future__ import annotations

import contextvars
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any

trace_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("trace_id", default="")

_PHONE_RE = re.compile(r"(\+?\d{3})[\d\s\-]{5,10}(\d{2})")
_EMAIL_RE = re.compile(r"([a-zA-Z0-9_.+-]{1,2})[a-zA-Z0-9_.+-]*(@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)")
_SECRET_RES = (
    re.compile(r"(bot)\d{6,}:[A-Za-z0-9_-]{20,}"),
    re.compile(r"((?:[?&]|\b)(?:key|token|access_token|id_token)=)[^&\s\"']+"),
)
_PII_KEYS = {"phone", "phone_number", "email", "full_name", "first_name", "last_name", "parent_phone", "parent_email"}


def get_trace_id() -> str:
    tid = trace_id_ctx.get()
    if not tid:
        tid = uuid.uuid4().hex
        trace_id_ctx.set(tid)
    return tid


def set_trace_id(trace_id: str | None = None) -> str:
    tid = trace_id or uuid.uuid4().hex
    trace_id_ctx.set(tid)
    return tid


def redact_secrets(text: str) -> str:
    """Remove bot tokens and credentials carried in URLs."""
    for pattern in _SECRET_RES:
        text = pattern.sub(r"\1[REDACTED]", text)
    return text


def silence_http_request_logs() -> None:
    """httpx logs every request URL at INFO, and Telegram URLs contain the bot token."""
    for name in ("httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)


def mask_pii_text(text: str) -> str:
    """Mask secrets, phone numbers and email addresses in free-form strings."""
    masked = _PHONE_RE.sub(lambda m: f"{m.group(1)}*****{m.group(2)}", redact_secrets(text))
    masked = _EMAIL_RE.sub(lambda m: f"{m.group(1)}***{m.group(2)}", masked)
    return masked


def mask_pii_dict(data: Any) -> Any:
    """Recursively mask known PII keys and embedded phone/email values."""
    if isinstance(data, dict):
        result = {}
        for k, v in data.items():
            if k.lower() in _PII_KEYS and isinstance(v, str) and v:
                if "@" in v:
                    result[k] = mask_pii_text(v)
                elif len(v) >= 4:
                    result[k] = f"{v[:2]}***{v[-2:]}"
                else:
                    result[k] = "***"
            else:
                result[k] = mask_pii_dict(v)
        return result
    if isinstance(data, list):
        return [mask_pii_dict(item) for item in data]
    if isinstance(data, str):
        return mask_pii_text(data)
    return data


class JSONFormatter(logging.Formatter):
    """Structured JSON formatter with automatic PII masking."""

    def format(self, record: logging.LogRecord) -> str:
        log_record: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "trace_id": trace_id_ctx.get() or None,
            "message": mask_pii_text(record.getMessage()),
        }
        # Include any extra structured attributes
        standard_keys = {
            "name", "msg", "args", "levelname", "levelno", "pathname", "filename",
            "module", "exc_info", "exc_text", "stack_info", "lineno", "funcName",
            "created", "msecs", "relativeCreated", "thread", "threadName",
            "processName", "process", "message", "taskName",
        }
        extras = {
            k: v for k, v in record.__dict__.items() if k not in standard_keys
        }
        if extras:
            log_record["extra"] = mask_pii_dict(extras)
        if record.exc_info:
            log_record["exception"] = redact_secrets(self.formatException(record.exc_info))
        return json.dumps(log_record, default=str, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    silence_http_request_logs()
    root = logging.getLogger()
    root.setLevel(level)
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JSONFormatter())
        root.addHandler(handler)
    else:
        for handler in root.handlers:
            handler.setFormatter(JSONFormatter())


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)
