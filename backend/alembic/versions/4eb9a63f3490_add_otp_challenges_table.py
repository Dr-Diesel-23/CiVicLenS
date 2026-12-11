"""add otp challenges table

Revision ID: 4eb9a63f3490
Revises: 9c3baf05d025
Create Date: 2026-12-11 00:15:33.204267

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '4eb9a63f3490'
down_revision: Union[str, None] = '9c3baf05d025'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # The API can create tables with ``Base.metadata.create_all`` before
    # migrations run on an existing dev database. In that case the table is
    # already present, so create only what is missing instead of failing.
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if inspector.has_table('otp_challenges'):
        existing_indexes = {
            index['name']
            for index in inspector.get_indexes('otp_challenges')
        }
        for index_name, columns in (
            ('ix_otp_challenges_created_at', ['created_at']),
            ('ix_otp_challenges_expires_at', ['expires_at']),
            ('ix_otp_challenges_phone', ['phone']),
        ):
            if index_name not in existing_indexes:
                op.create_index(op.f(index_name), 'otp_challenges', columns, unique=False)
        return

    op.create_table('otp_challenges',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('phone', sa.String(length=20), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('role', sa.String(length=20), nullable=False),
    sa.Column('department_id', sa.String(length=32), nullable=True),
    sa.Column('code_salt', sa.String(length=32), nullable=False),
    sa.Column('code_hash', sa.String(length=128), nullable=False),
    sa.Column('attempts', sa.Integer(), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('consumed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('request_ip', sa.String(length=64), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['department_id'], ['departments.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_otp_challenges_created_at'), 'otp_challenges', ['created_at'], unique=False)
    op.create_index(op.f('ix_otp_challenges_expires_at'), 'otp_challenges', ['expires_at'], unique=False)
    op.create_index(op.f('ix_otp_challenges_phone'), 'otp_challenges', ['phone'], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    if not sa.inspect(bind).has_table('otp_challenges'):
        return
    op.drop_index(op.f('ix_otp_challenges_phone'), table_name='otp_challenges')
    op.drop_index(op.f('ix_otp_challenges_expires_at'), table_name='otp_challenges')
    op.drop_index(op.f('ix_otp_challenges_created_at'), table_name='otp_challenges')
    op.drop_table('otp_challenges')
