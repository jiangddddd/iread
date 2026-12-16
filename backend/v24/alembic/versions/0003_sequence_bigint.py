"""Allow millisecond-scale client synchronization sequences.

Revision ID: 0003_sequence_bigint
Create Date: 2026-12-15

Only widens sequence columns to BIGINT. Existing IDs, positions and user data
are preserved; JavaScript-safe integers fit without PostgreSQL INTEGER overflow.
"""
import sqlalchemy as sa
from alembic import op

revision = "0003_sequence_bigint"
down_revision = "0002_v24_sync"
branch_labels = None
depends_on = None

COLUMNS = (
    ("reading_progress", "last_sequence"),
    ("reading_progress_events", "sequence"),
    ("insights_progress", "last_sequence"),
    ("listening_events", "sequence"),
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    for table, column in COLUMNS:
        if table not in tables:
            continue
        columns = {item["name"]: item for item in inspector.get_columns(table)}
        current = columns.get(column, {}).get("type")
        if current is not None and not isinstance(current, sa.BigInteger):
            op.alter_column(table, column, existing_type=current,
                            type_=sa.BigInteger(), existing_nullable=False)


def downgrade() -> None:
    for table, column in COLUMNS:
        op.alter_column(table, column, existing_type=sa.BigInteger(),
                        type_=sa.Integer(), existing_nullable=False)
