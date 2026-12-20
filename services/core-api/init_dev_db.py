"""Initialize local SQLite dev database and seed exam profiles + plans."""

from __future__ import annotations

import asyncio

from app.core.database import Base, get_engine, get_session_factory
import app.modules.admin_cms.models  # noqa: F401
import app.modules.analytics_events.models  # noqa: F401
import app.modules.assessment.models  # noqa: F401
import app.modules.billing.models  # noqa: F401
import app.modules.catalog.models  # noqa: F401
import app.modules.classroom.models  # noqa: F401
import app.modules.identity.models  # noqa: F401
import app.modules.learning_plan.models  # noqa: F401
import app.modules.notifications.models  # noqa: F401
import app.modules.practice.models  # noqa: F401
from app.seeds.exam_profiles import seed_exam_profiles


async def init() -> None:
    async with get_engine().begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with get_session_factory()() as session:
        await seed_exam_profiles(session)
        await session.commit()
    print("Dev DB initialized and seeded successfully.")


if __name__ == "__main__":
    asyncio.run(init())
