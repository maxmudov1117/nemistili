"""Add practice_daily_speaking_sessions, practice_daily_speaking_turns, and live_results.user_id (ADR-002).

Revision ID: 0004_daily_speaking
Revises: 0003_adaptive_placement
Create Date: 2026-12-07 18:30:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

from app.core.database import GUID

revision: str = "0004_daily_speaking"
down_revision: Union[str, None] = "0003_adaptive_placement"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    # 1. Add nullable user_id to practice_live_results for real user dashboard sync
    if inspector.has_table("practice_live_results"):
        cols = {c["name"] for c in inspector.get_columns("practice_live_results")}
        indexes = {idx["name"] for idx in inspector.get_indexes("practice_live_results")}
        if "user_id" not in cols:
            op.add_column("practice_live_results", sa.Column("user_id", GUID(), nullable=True))
        if "ix_practice_live_results_user_id" not in indexes:
            op.create_index(
                "ix_practice_live_results_user_id",
                "practice_live_results",
                ["user_id"],
                unique=False,
            )

    # 2. Daily Speaking sessions table
    if not inspector.has_table("practice_daily_speaking_sessions"):
        op.create_table(
            "practice_daily_speaking_sessions",
            sa.Column("id", GUID(), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                GUID(),
                sa.ForeignKey("identity_users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("persona_id", sa.String(length=64), nullable=False),
            sa.Column("mission_id", sa.String(length=64), nullable=False),
            sa.Column("cefr_level", sa.String(length=16), nullable=False, server_default="B1"),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="in_progress"),
            sa.Column("turn_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("max_turns", sa.Integer(), nullable=False, server_default="12"),
            sa.Column("completed_goals_json", sa.JSON(), nullable=False),
            sa.Column("xp_earned", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("duration_sec", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("current_redemittel_json", sa.JSON(), nullable=False),
            sa.Column("saved_phrases_json", sa.JSON(), nullable=False),
            sa.Column("summary_json", sa.JSON(), nullable=True),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_practice_daily_speaking_sessions_user_id",
            "practice_daily_speaking_sessions",
            ["user_id"],
            unique=False,
        )
        op.create_index(
            "ix_practice_daily_speaking_sessions_persona_id",
            "practice_daily_speaking_sessions",
            ["persona_id"],
            unique=False,
        )

    # 3. Daily Speaking turns table
    if not inspector.has_table("practice_daily_speaking_turns"):
        op.create_table(
            "practice_daily_speaking_turns",
            sa.Column("id", GUID(), primary_key=True, nullable=False),
            sa.Column(
                "session_id",
                GUID(),
                sa.ForeignKey("practice_daily_speaking_sessions.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("user_id", GUID(), nullable=False),
            sa.Column("turn_index", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("learner_text_de", sa.Text(), nullable=False),
            sa.Column("persona_reply_de", sa.Text(), nullable=False),
            sa.Column("is_natural", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("corrected_de", sa.Text(), nullable=False),
            sa.Column("b2_upgrade_de", sa.Text(), nullable=True),
            sa.Column("explanation_text", sa.Text(), nullable=False, server_default=""),
            sa.Column("issue_tag", sa.String(length=64), nullable=True),
            sa.Column("xp_delta", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_practice_daily_speaking_turns_session_id",
            "practice_daily_speaking_turns",
            ["session_id"],
            unique=False,
        )
        op.create_index(
            "ix_practice_daily_speaking_turns_user_id",
            "practice_daily_speaking_turns",
            ["user_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("practice_daily_speaking_turns"):
        turn_indexes = {idx["name"] for idx in inspector.get_indexes("practice_daily_speaking_turns")}
        for idx_name in (
            "ix_practice_daily_speaking_turns_user_id",
            "ix_practice_daily_speaking_turns_session_id",
        ):
            if idx_name in turn_indexes:
                op.drop_index(idx_name, table_name="practice_daily_speaking_turns")
        op.drop_table("practice_daily_speaking_turns")

    if inspector.has_table("practice_daily_speaking_sessions"):
        sess_indexes = {idx["name"] for idx in inspector.get_indexes("practice_daily_speaking_sessions")}
        for idx_name in (
            "ix_practice_daily_speaking_sessions_persona_id",
            "ix_practice_daily_speaking_sessions_user_id",
        ):
            if idx_name in sess_indexes:
                op.drop_index(idx_name, table_name="practice_daily_speaking_sessions")
        op.drop_table("practice_daily_speaking_sessions")

    if inspector.has_table("practice_live_results"):
        cols = {c["name"] for c in inspector.get_columns("practice_live_results")}
        indexes = {idx["name"] for idx in inspector.get_indexes("practice_live_results")}
        with op.batch_alter_table("practice_live_results") as batch_op:
            if "ix_practice_live_results_user_id" in indexes:
                batch_op.drop_index("ix_practice_live_results_user_id")
            if "user_id" in cols:
                batch_op.drop_column("user_id")
