"""Initial schema for Sprachwerk Core API modular monolith (all 10 modules).

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-02 10:45:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

from app.core.database import Base

# Ensure all 10 module models are imported and registered on Base.metadata
from app.modules.identity import models as _identity_models  # noqa: F401
from app.modules.catalog import models as _catalog_models  # noqa: F401
from app.modules.practice import models as _practice_models  # noqa: F401
from app.modules.assessment import models as _assessment_models  # noqa: F401
from app.modules.learning_plan import models as _learning_plan_models  # noqa: F401
from app.modules.billing import models as _billing_models  # noqa: F401
from app.modules.classroom import models as _classroom_models  # noqa: F401
from app.modules.notifications import models as _notifications_models  # noqa: F401
from app.modules.admin_cms import models as _admin_cms_models  # noqa: F401
from app.modules.analytics_events import models as _analytics_models  # noqa: F401

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind, checkfirst=True)
