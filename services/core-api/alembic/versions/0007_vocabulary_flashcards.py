"""Create practice_vocabulary_cards table for mistakes & spaced-repetition flashcards.

Revision ID: 0007_vocabulary_flashcards
Revises: 0006_admin_suite_v2
Create Date: 2026-12-21 04:48:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

from app.core.database import GUID

revision: str = "0007_vocabulary_flashcards"
down_revision: Union[str, None] = "0006_admin_suite_v2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if not inspector.has_table("practice_vocabulary_cards"):
        op.create_table(
            "practice_vocabulary_cards",
            sa.Column("id", GUID(), primary_key=True),
            sa.Column(
                "user_id",
                GUID(),
                sa.ForeignKey("identity_users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("card_type", sa.String(length=24), nullable=False, server_default="phrase"),
            sa.Column("source_session_id", GUID(), nullable=True),
            sa.Column("front_de", sa.Text(), nullable=False),
            sa.Column("back_de", sa.Text(), nullable=False),
            sa.Column("explanation_uz", sa.Text(), nullable=False, server_default=""),
            sa.Column("issue_tag", sa.String(length=64), nullable=True),
            sa.Column("cefr_level", sa.String(length=8), nullable=False, server_default="B1"),
            sa.Column("mastered", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("review_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("next_review_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)
    if inspector.has_table("practice_vocabulary_cards"):
        op.drop_table("practice_vocabulary_cards")
