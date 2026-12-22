"""Add practice schedule choices to users (ADR-005).

Revision ID: 0009_practice_schedule
Revises: 0008_admin_password
Create Date: 2026-12-23 06:00:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009_practice_schedule"
down_revision: Union[str, None] = "0008_admin_password"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = ("practice_days_per_week", "daily_practice_minutes")


def upgrade() -> None:
    # 0001 creates tables from the current models, so fresh databases already have these columns.
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("identity_users")}
    for name in _COLUMNS:
        if name not in existing:
            op.add_column("identity_users", sa.Column(name, sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("identity_users") as batch:
        for name in reversed(_COLUMNS):
            batch.drop_column(name)
