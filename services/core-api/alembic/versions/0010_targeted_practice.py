"""Add the practice topic to conversations and plan exercises (ADR-006).

Revision ID: 0010_targeted_practice
Revises: 0009_practice_schedule
Create Date: 2026-12-23 12:00:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010_targeted_practice"
down_revision: Union[str, None] = "0009_practice_schedule"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = (("practice_daily_speaking_sessions", "focus_topic"), ("lp_plan_items", "topic_code"))


def upgrade() -> None:
    # 0001 creates tables from the current models, so fresh databases already have these columns.
    inspector = sa.inspect(op.get_bind())
    for table, name in _COLUMNS:
        if name not in {c["name"] for c in inspector.get_columns(table)}:
            op.add_column(table, sa.Column(name, sa.String(length=32), nullable=True))


def downgrade() -> None:
    for table, name in reversed(_COLUMNS):
        with op.batch_alter_table(table) as batch:
            batch.drop_column(name)
