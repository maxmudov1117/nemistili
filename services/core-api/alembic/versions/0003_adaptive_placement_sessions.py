"""Add practice_placement_sessions and practice_placement_item_responses tables (ADR-001).

Revision ID: 0003_adaptive_placement
Revises: 0002_p0_security_receipt_hash
Create Date: 2026-12-07 03:15:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

from app.core.database import GUID

revision: str = "0003_adaptive_placement"
down_revision: Union[str, None] = "0002_p0_security_receipt_hash"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if not inspector.has_table("practice_placement_sessions"):
        op.create_table(
            "practice_placement_sessions",
            sa.Column("id", GUID(), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                GUID(),
                sa.ForeignKey("identity_users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("self_reported_goal", sa.String(length=16), nullable=False, server_default="unknown"),
            sa.Column("variant_code", sa.String(length=16), nullable=False, server_default="A"),
            sa.Column("stage1_cefr", sa.String(length=8), nullable=False, server_default="B1"),
            sa.Column("adaptive_tier", sa.String(length=8), nullable=True),
            sa.Column("current_section", sa.String(length=32), nullable=False, server_default="lesen"),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="in_progress"),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("replays_used_json", sa.JSON(), nullable=False),
            sa.Column("telemetry_json", sa.JSON(), nullable=False),
            sa.Column("scores_json", sa.JSON(), nullable=False),
            sa.Column("estimated_cefr", sa.String(length=16), nullable=True),
            sa.Column("confidence_margin", sa.Integer(), nullable=False, server_default="6"),
            sa.Column("weak_skills_json", sa.JSON(), nullable=False),
            sa.Column("result_summary_json", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_practice_placement_sessions_user_id",
            "practice_placement_sessions",
            ["user_id"],
            unique=False,
        )

    if not inspector.has_table("practice_placement_item_responses"):
        op.create_table(
            "practice_placement_item_responses",
            sa.Column("id", GUID(), primary_key=True, nullable=False),
            sa.Column(
                "session_id",
                GUID(),
                sa.ForeignKey("practice_placement_sessions.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("user_id", GUID(), nullable=False),
            sa.Column("section_code", sa.String(length=32), nullable=False),
            sa.Column("item_id", sa.String(length=64), nullable=False),
            sa.Column("cefr_tier", sa.String(length=8), nullable=False),
            sa.Column("item_type", sa.String(length=32), nullable=False),
            sa.Column("submitted_json", sa.JSON(), nullable=False),
            sa.Column("is_correct", sa.Boolean(), nullable=True),
            sa.Column("earned_points", sa.Float(), nullable=False, server_default="0"),
            sa.Column("max_points", sa.Float(), nullable=False, server_default="0"),
            sa.Column("time_spent_ms", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("skill_tags_json", sa.JSON(), nullable=False),
            sa.Column("feedback_json", sa.JSON(), nullable=False),
            sa.Column("audio_ref", sa.String(length=512), nullable=True),
            sa.Column("audio_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_practice_placement_item_responses_session_id",
            "practice_placement_item_responses",
            ["session_id"],
            unique=False,
        )
        op.create_index(
            "ix_practice_placement_item_responses_user_id",
            "practice_placement_item_responses",
            ["user_id"],
            unique=False,
        )
        op.create_index(
            "ix_practice_placement_item_responses_item_id",
            "practice_placement_item_responses",
            ["item_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("practice_placement_item_responses"):
        item_indexes = {idx["name"] for idx in inspector.get_indexes("practice_placement_item_responses")}
        for idx_name in (
            "ix_practice_placement_item_responses_item_id",
            "ix_practice_placement_item_responses_user_id",
            "ix_practice_placement_item_responses_session_id",
        ):
            if idx_name in item_indexes:
                op.drop_index(idx_name, table_name="practice_placement_item_responses")
        op.drop_table("practice_placement_item_responses")

    if inspector.has_table("practice_placement_sessions"):
        sess_indexes = {idx["name"] for idx in inspector.get_indexes("practice_placement_sessions")}
        if "ix_practice_placement_sessions_user_id" in sess_indexes:
            op.drop_index("ix_practice_placement_sessions_user_id", table_name="practice_placement_sessions")
        op.drop_table("practice_placement_sessions")
