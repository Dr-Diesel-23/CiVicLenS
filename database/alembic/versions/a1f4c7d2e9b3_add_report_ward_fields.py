"""add resolved BBMP ward fields to reports

Revision ID: a1f4c7d2e9b3
Revises: 7c1a9e5b2d40
Create Date: 2026-12-28 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a1f4c7d2e9b3"
down_revision: Union[str, None] = "7c1a9e5b2d40"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("reports", sa.Column("ward_no", sa.Integer(), nullable=True))
    op.add_column("reports", sa.Column("ward_name", sa.String(length=120), nullable=True))
    op.create_index("ix_reports_ward_no", "reports", ["ward_no"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_reports_ward_no", table_name="reports")
    op.drop_column("reports", "ward_name")
    op.drop_column("reports", "ward_no")
