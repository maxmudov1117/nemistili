"""Versioned CEFR rubric loader for Sprachwerk assessments."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

_RUBRICS_DIR = Path(__file__).resolve().parent


@lru_cache(maxsize=32)
def load_rubric(rubric_id: str) -> dict[str, Any]:
    """Load a versioned JSON rubric file by ID (e.g. 'b1_sprechen_v1')."""
    filename = rubric_id if rubric_id.endswith(".json") else f"{rubric_id}.json"
    path = _RUBRICS_DIR / filename
    if not path.is_file():
        raise FileNotFoundError(f"Rubric not found: {rubric_id}")
    with path.open("r", encoding="utf-8") as fh:
        data: dict[str, Any] = json.load(fh)
    return data


def list_rubrics() -> list[str]:
    """Return available rubric IDs."""
    return sorted(p.stem for p in _RUBRICS_DIR.glob("*.json"))
