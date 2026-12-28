"""add email dispatch fields to reports

Revision ID: b3e7d9f1a2c4
Revises: a1f4c7d2e9b3
Create Date: 2026-12-28 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b3e7d9f1a2c4"
down_revision: Union[str, None] = "a1f4c7d2e9b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "reports", sa.Column("email_sent", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    op.add_column(
        "reports",
        sa.Column("email_sent_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("reports", "email_sent_at")
    op.drop_column("reports", "email_sent")
