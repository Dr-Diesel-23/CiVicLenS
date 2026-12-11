"""split traffic and waterlogging categories

Revision ID: 7c1a9e5b2d40
Revises: 4eb9a63f3490
Create Date: 2026-12-11 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "7c1a9e5b2d40"
down_revision: Union[str, None] = "4eb9a63f3490"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE categories
        SET label = 'Traffic Signal / Congestion',
            icon = '🚦',
            placeholder = 'e.g., Signal malfunctioning at Sony World Junction...'
        WHERE id = 'traffic'
        """
    )
    op.execute(
        """
        INSERT INTO categories (id, label, icon, placeholder, department_id)
        VALUES (
            'waterlogging',
            'Waterlogging / Flooding',
            '🌊',
            'e.g., Knee-deep water on 80ft Road after rain...',
            'bbmp'
        )
        ON CONFLICT (id) DO UPDATE SET
            label = EXCLUDED.label,
            icon = EXCLUDED.icon,
            placeholder = EXCLUDED.placeholder,
            department_id = EXCLUDED.department_id
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM categories WHERE id = 'waterlogging'")
    op.execute(
        """
        UPDATE categories
        SET label = 'Traffic Signal / Waterlogging',
            icon = '🚦',
            placeholder = 'e.g., Signal malfunctioning at Sony World Junction...'
        WHERE id = 'traffic'
        """
    )
