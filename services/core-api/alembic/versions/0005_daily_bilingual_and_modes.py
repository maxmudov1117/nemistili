"""Add bilingual dialogue fields, modes, voice gender, and vocab bonus tracking to Daily Speaking.

Revision ID: 0005_daily_bilingual_modes
Revises: 0004_daily_speaking
Create Date: 2026-12-07 19:10:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

revision: str = "0005_daily_bilingual_modes"
down_revision: Union[str, None] = "0004_daily_speaking"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("practice_daily_speaking_sessions"):
        cols = {c["name"] for c in inspector.get_columns("practice_daily_speaking_sessions")}
        if "dialogue_mode" not in cols:
            op.add_column(
                "practice_daily_speaking_sessions",
                sa.Column("dialogue_mode", sa.String(length=32), nullable=False, server_default="mission"),
            )
        if "learner_level" not in cols:
            op.add_column(
                "practice_daily_speaking_sessions",
                sa.Column("learner_level", sa.String(length=8), nullable=False, server_default="B1"),
            )
        if "voice_gender" not in cols:
            op.add_column(
                "practice_daily_speaking_sessions",
                sa.Column("voice_gender", sa.String(length=16), nullable=False, server_default="male"),
            )
        if "used_vocab_json" not in cols:
            op.add_column(
                "practice_daily_speaking_sessions",
                sa.Column("used_vocab_json", sa.JSON(), nullable=False, server_default="[]"),
            )

    if inspector.has_table("practice_daily_speaking_turns"):
        cols = {c["name"] for c in inspector.get_columns("practice_daily_speaking_turns")}
        if "persona_reaction_local" not in cols:
            op.add_column(
                "practice_daily_speaking_turns",
                sa.Column("persona_reaction_local", sa.Text(), nullable=False, server_default=""),
            )
        if "persona_reply_translation" not in cols:
            op.add_column(
                "practice_daily_speaking_turns",
                sa.Column("persona_reply_translation", sa.Text(), nullable=False, server_default=""),
            )
        if "emotion" not in cols:
            op.add_column(
                "practice_daily_speaking_turns",
                sa.Column("emotion", sa.String(length=32), nullable=False, server_default="happy"),
            )
        if "used_vocab_words_json" not in cols:
            op.add_column(
                "practice_daily_speaking_turns",
                sa.Column("used_vocab_words_json", sa.JSON(), nullable=False, server_default="[]"),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("practice_daily_speaking_turns"):
        cols = {c["name"] for c in inspector.get_columns("practice_daily_speaking_turns")}
        for col in ("used_vocab_words_json", "emotion", "persona_reply_translation", "persona_reaction_local"):
            if col in cols:
                op.drop_column("practice_daily_speaking_turns", col)

    if inspector.has_table("practice_daily_speaking_sessions"):
        cols = {c["name"] for c in inspector.get_columns("practice_daily_speaking_sessions")}
        for col in ("used_vocab_json", "voice_gender", "learner_level", "dialogue_mode"):
            if col in cols:
                op.drop_column("practice_daily_speaking_sessions", col)
