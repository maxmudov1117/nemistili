"""Admin Suite v2.0 schema additions: internal/bonus fields, broadcast campaigns, weekly news.

Revision ID: 0006_admin_suite_v2
Revises: 0005_daily_bilingual_modes
Create Date: 2026-12-21 01:15:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

from app.core.database import GUID

revision: str = "0006_admin_suite_v2"
down_revision: Union[str, None] = "0005_daily_bilingual_modes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("identity_users"):
        cols = {c["name"] for c in inspector.get_columns("identity_users")}
        if "is_internal" not in cols:
            op.add_column(
                "identity_users",
                sa.Column("is_internal", sa.Boolean(), nullable=False, server_default=sa.false()),
            )
        if "bonus_minutes" not in cols:
            op.add_column(
                "identity_users",
                sa.Column("bonus_minutes", sa.Integer(), nullable=False, server_default="0"),
            )

    if not inspector.has_table("admin_broadcast_campaigns"):
        op.create_table(
            "admin_broadcast_campaigns",
            sa.Column("id", GUID(), primary_key=True),
            sa.Column("actor_user_id", GUID(), nullable=False, index=True),
            sa.Column("actor_name", sa.String(length=255), nullable=False, server_default="Admin"),
            sa.Column("channel", sa.String(length=32), nullable=False, server_default="telegram"),
            sa.Column("segment", sa.String(length=64), nullable=False, server_default="all"),
            sa.Column("title", sa.String(length=255), nullable=False, server_default=""),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("link_url", sa.String(length=512), nullable=True),
            sa.Column("link_text", sa.String(length=128), nullable=True),
            sa.Column("targeted", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("sent", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("failed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_test", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )

    if not inspector.has_table("admin_weekly_news"):
        op.create_table(
            "admin_weekly_news",
            sa.Column("id", GUID(), primary_key=True),
            sa.Column("actor_user_id", GUID(), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("summary", sa.Text(), nullable=False),
            sa.Column("link_url", sa.String(length=512), nullable=True),
            sa.Column("link_text", sa.String(length=128), nullable=True),
            sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("admin_weekly_news"):
        op.drop_table("admin_weekly_news")

    if inspector.has_table("admin_broadcast_campaigns"):
        op.drop_table("admin_broadcast_campaigns")

    if inspector.has_table("identity_users"):
        cols = {c["name"] for c in inspector.get_columns("identity_users")}
        if "bonus_minutes" in cols:
            op.drop_column("identity_users", "bonus_minutes")
        if "is_internal" in cols:
            op.drop_column("identity_users", "is_internal")
