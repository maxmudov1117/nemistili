"""Add admin panel password fields (ADR-004).

Revision ID: 0008_admin_password
Revises: 0007_vocabulary_flashcards
Create Date: 2026-12-22 19:00:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008_admin_password"
down_revision: Union[str, None] = "0007_vocabulary_flashcards"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _columns(table: str) -> set[str]:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    # 0001 creates tables from the current models, so fresh databases already have these columns.
    users = _columns("identity_users")
    if "admin_password_hash" not in users:
        op.add_column("identity_users", sa.Column("admin_password_hash", sa.String(length=128), nullable=True))
    if "admin_password_attempts" not in users:
        op.add_column(
            "identity_users",
            sa.Column("admin_password_attempts", sa.Integer(), nullable=False, server_default="0"),
        )
    if "admin_password_locked_until" not in users:
        op.add_column(
            "identity_users",
            sa.Column("admin_password_locked_until", sa.DateTime(timezone=True), nullable=True),
        )
    if "admin_verified_at" not in _columns("identity_device_sessions"):
        op.add_column(
            "identity_device_sessions",
            sa.Column("admin_verified_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    with op.batch_alter_table("identity_device_sessions") as batch:
        batch.drop_column("admin_verified_at")
    with op.batch_alter_table("identity_users") as batch:
        batch.drop_column("admin_password_locked_until")
        batch.drop_column("admin_password_attempts")
        batch.drop_column("admin_password_hash")
