"""P0 security migration: receipt SHA-256 hash & reference code, target_exam_date, and user_consents table.

Revision ID: 0002_p0_security_receipt_hash
Revises: 0001_initial_schema
Create Date: 2026-12-03 12:30:00+00:00
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect as sa_inspect

from app.core.database import GUID

revision: str = "0002_p0_security_receipt_hash"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    # 1. Ensure identity_users.target_exam_date exists (for databases stamped from 0001)
    if inspector.has_table("identity_users"):
        user_cols = {c["name"] for c in inspector.get_columns("identity_users")}
        if "target_exam_date" not in user_cols:
            op.add_column("identity_users", sa.Column("target_exam_date", sa.Date(), nullable=True))

    # 2. Add anti-fraud columns to billing_manual_receipts
    if inspector.has_table("billing_manual_receipts"):
        rcpt_cols = {c["name"] for c in inspector.get_columns("billing_manual_receipts")}
        rcpt_indexes = {idx["name"] for idx in inspector.get_indexes("billing_manual_receipts")}

        if "file_sha256" not in rcpt_cols:
            op.add_column("billing_manual_receipts", sa.Column("file_sha256", sa.String(length=64), nullable=True))
        if "ix_billing_manual_receipts_file_sha256" not in rcpt_indexes:
            op.create_index(
                "ix_billing_manual_receipts_file_sha256",
                "billing_manual_receipts",
                ["file_sha256"],
                unique=True,
            )

        if "payment_reference_code" not in rcpt_cols:
            op.add_column(
                "billing_manual_receipts",
                sa.Column("payment_reference_code", sa.String(length=32), nullable=True),
            )
        if "ix_billing_manual_receipts_payment_reference_code" not in rcpt_indexes:
            op.create_index(
                "ix_billing_manual_receipts_payment_reference_code",
                "billing_manual_receipts",
                ["payment_reference_code"],
                unique=False,
            )

    # 3. Create identity_user_consents table for age & AI/voice consent records
    if not inspector.has_table("identity_user_consents"):
        op.create_table(
            "identity_user_consents",
            sa.Column("id", GUID(), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                GUID(),
                sa.ForeignKey("identity_users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("age_confirmed", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("terms_and_ai_consent", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("consent_version", sa.String(length=32), nullable=False, server_default="v1.0"),
            sa.Column("ip_address", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_identity_user_consents_user_id",
            "identity_user_consents",
            ["user_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa_inspect(bind)

    if inspector.has_table("identity_user_consents"):
        consent_indexes = {idx["name"] for idx in inspector.get_indexes("identity_user_consents")}
        if "ix_identity_user_consents_user_id" in consent_indexes:
            op.drop_index("ix_identity_user_consents_user_id", table_name="identity_user_consents")
        op.drop_table("identity_user_consents")

    if inspector.has_table("billing_manual_receipts"):
        rcpt_cols = {c["name"] for c in inspector.get_columns("billing_manual_receipts")}
        rcpt_indexes = {idx["name"] for idx in inspector.get_indexes("billing_manual_receipts")}
        with op.batch_alter_table("billing_manual_receipts") as batch_op:
            if "ix_billing_manual_receipts_payment_reference_code" in rcpt_indexes:
                batch_op.drop_index("ix_billing_manual_receipts_payment_reference_code")
            if "ix_billing_manual_receipts_file_sha256" in rcpt_indexes:
                batch_op.drop_index("ix_billing_manual_receipts_file_sha256")
            if "payment_reference_code" in rcpt_cols:
                batch_op.drop_column("payment_reference_code")
            if "file_sha256" in rcpt_cols:
                batch_op.drop_column("file_sha256")
