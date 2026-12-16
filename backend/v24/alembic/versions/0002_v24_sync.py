"""V2.4 同步契约：观点、操作去重、精读进度、首页活动、笔记本地 ID、进度修订与最远锚点

Revision ID: 0002_v24_sync
Create Date: 2026-12-15

兼容两种起点：
- 全新数据库：0001 已按当前模型建齐全部表和列，本迁移全部跳过；
- 一期旧数据库：只增不删 —— 新增 4 张表、3 个列和 1 个唯一约束，历史数据保留。
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002_v24_sync"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def _column_names(insp, table: str) -> set[str]:
    return {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    # 1. 新表：insights / sync_operations / insights_progress / home_activity。
    #    checkfirst=True 只补缺失的表，已存在的表与数据不受影响。
    from app.db import Base
    import app.models  # noqa: F401  确保所有模型已注册到 metadata
    Base.metadata.create_all(bind=bind, checkfirst=True)

    insp = sa.inspect(bind)

    # 2. 旧表新列（一期库增补；新库已存在则跳过）
    if "client_note_id" not in _column_names(insp, "notes"):
        op.add_column("notes", sa.Column("client_note_id", sa.String(64), nullable=True))
    if "revision_id" not in _column_names(insp, "reading_progress"):
        op.add_column("reading_progress",
                      sa.Column("revision_id", postgresql.UUID(as_uuid=True), nullable=True))
    if "max_anchor" not in _column_names(insp, "reading_progress"):
        op.add_column("reading_progress",
                      sa.Column("max_anchor", postgresql.JSONB(), nullable=True))

    # 3. 笔记本地 ID 联合唯一（PostgreSQL 中多个 NULL 互不冲突，旧笔记不受影响）
    insp = sa.inspect(bind)
    existing_uq = {uq["name"] for uq in insp.get_unique_constraints("notes")}
    if "uq_notes_user_client" not in existing_uq:
        op.create_unique_constraint("uq_notes_user_client", "notes",
                                    ["user_id", "client_note_id"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    existing_uq = {uq["name"] for uq in insp.get_unique_constraints("notes")} \
        if "notes" in tables else set()
    if "uq_notes_user_client" in existing_uq:
        op.drop_constraint("uq_notes_user_client", "notes", type_="unique")
    if "notes" in tables and "client_note_id" in _column_names(insp, "notes"):
        op.drop_column("notes", "client_note_id")
    if "reading_progress" in tables:
        if "max_anchor" in _column_names(insp, "reading_progress"):
            op.drop_column("reading_progress", "max_anchor")
        if "revision_id" in _column_names(insp, "reading_progress"):
            op.drop_column("reading_progress", "revision_id")

    for t in ("home_activity", "insights_progress", "sync_operations", "insights"):
        if t in tables:
            op.drop_table(t)
