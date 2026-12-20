"""Alembic async environment configuration for Sprachwerk Core API."""

from __future__ import annotations

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core.config import get_settings
from app.core.database import Base

# Import all module models so Base.metadata is fully populated for autogenerate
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

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

settings = get_settings()
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Run migrations in 'online' async mode."""
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
