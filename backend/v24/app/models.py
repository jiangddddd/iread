"""SQLAlchemy models. UUID PKs, TIMESTAMPTZ UTC, optimistic-lock version columns on editable objects."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> uuid.UUID:
    return uuid.uuid4()


def ts():
    return DateTime(timezone=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    username: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    nickname: Mapped[str] = mapped_column(String(64), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(512))
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    disabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class AdminUser(Base):
    __tablename__ = "admin_users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)  # editor|publisher|super_admin
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class RefreshToken(Base):
    """Only hashes of refresh tokens are stored."""
    __tablename__ = "refresh_tokens"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    owner_type: Mapped[str] = mapped_column(String(8), nullable=False)  # user|admin
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(ts(), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(ts())
    replaced_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_refresh_owner", "owner_type", "owner_id"),)


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("categories.id"))
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (
        UniqueConstraint("parent_id", "name", name="uq_category_sibling_name"),
    )


class Book(Base):
    """Books use stable public slugs as their primary key."""
    __tablename__ = "books"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    author: Mapped[str] = mapped_column(String(128), nullable=False)
    primary_category_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("categories.id"))
    category_ids: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    long_description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    rating: Mapped[str] = mapped_column(String(8), nullable=False, default="0.0")
    readers: Mapped[str] = mapped_column(String(32), nullable=False, default="0")
    color: Mapped[str] = mapped_column(String(16), nullable=False, default="#173f35")
    accent: Mapped[str] = mapped_column(String(16), nullable=False, default="#d6e5a8")
    mark: Mapped[str] = mapped_column(String(4), nullable=False, default="书")
    is_editors_pick: Mapped[bool] = mapped_column(Boolean, default=False)
    is_new: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")  # draft|published|offline
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    published_revision_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    published_at: Mapped[datetime | None] = mapped_column(ts())
    map_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    outline_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (Index("ix_books_status", "status"),)


class BookRevision(Base):
    """Immutable snapshot of a book draft or published state."""
    __tablename__ = "book_revisions"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")  # draft|published
    snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_book_revisions_book", "book_id", "created_at"),)


class Chapter(Base):
    __tablename__ = "chapters"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    unit: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    estimated_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    draft_revision_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    published_revision_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_chapters_book_order", "book_id", "order"),)


class ChapterRevision(Base):
    """Immutable content snapshot of a chapter; never overwritten in place."""
    __tablename__ = "chapter_revisions"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    chapter_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("chapters.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    blocks: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class Lesson(Base):
    __tablename__ = "lessons"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    script: Mapped[str] = mapped_column(Text, nullable=False, default="")
    outline: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    draft_version_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    published_version_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_lessons_book", "book_id", "order"),)


class LessonVersion(Base):
    """Audio snapshot of a lesson; replacing the audio creates a new version id."""
    __tablename__ = "lesson_versions"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    lesson_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lessons.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    audio_file: Mapped[str | None] = mapped_column(String(512))  # private storage path
    duration_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    audio_status: Mapped[str] = mapped_column(String(16), nullable=False, default="none")  # ready|none
    script: Mapped[str] = mapped_column(Text, nullable=False, default="")
    outline: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class Quiz(Base):
    __tablename__ = "quizzes"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    published_version_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class QuizVersion(Base):
    """Server-side snapshot of questions + answers + explanations at a fixed version."""
    __tablename__ = "quiz_versions"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    quiz_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("quizzes.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    questions: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)  # includes answers server-side
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    quiz_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("quizzes.id"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    quiz_version_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("quiz_versions.id"), nullable=False)
    draft_answers: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    settled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    score: Mapped[int | None] = mapped_column(Integer)
    passed: Mapped[bool | None] = mapped_column(Boolean)
    final_answers: Mapped[dict | None] = mapped_column(JSONB)
    idempotency_key: Mapped[str | None] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    settled_at: Mapped[datetime | None] = mapped_column(ts())
    __table_args__ = (Index("ix_attempts_user", "user_id"),)


class UserQuizPass(Base):
    """Unique per (user, quiz): first pass reward only."""
    __tablename__ = "user_quiz_passes"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    quiz_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("quizzes.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "quiz_id", name="uq_user_quiz_pass"),)


class UserExp(Base):
    __tablename__ = "user_exp"
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    exp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Shelf(Base):
    __tablename__ = "shelves"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="reading")  # want|reading|done
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "book_id", name="uq_shelf_user_book"),)


class Note(Base):
    __tablename__ = "notes"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    client_note_id: Mapped[str | None] = mapped_column(String(64))  # V2.4 创建去重
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    type: Mapped[str] = mapped_column(String(16), nullable=False)  # highlight|reading|lesson|official|free
    content: Mapped[str] = mapped_column(Text, nullable=False)
    quote: Mapped[str | None] = mapped_column(Text)
    chapter_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("chapters.id"))
    chapter_version_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    block_id: Mapped[str | None] = mapped_column(String(64))
    anchor_start: Mapped[int | None] = mapped_column(Integer)
    anchor_end: Mapped[int | None] = mapped_column(Integer)
    lesson_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("lessons.id"))
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (
        Index("ix_notes_user_book", "user_id", "book_id"),
        UniqueConstraint("user_id", "client_note_id", name="uq_notes_user_client"),
    )


class ReadingProgress(Base):
    __tablename__ = "reading_progress"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    revision_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))  # V2.4 图书修订
    chapter_version_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    anchor: Mapped[dict | None] = mapped_column(JSONB)
    max_anchor: Mapped[dict | None] = mapped_column(JSONB)  # V2.4 同修订内最远锚点
    max_position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    marked_complete: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_sequence: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "book_id", name="uq_progress_user_book"),)


class ReadingProgressEvent(Base):
    """device_id + sequence dedupe for reading sync."""
    __tablename__ = "reading_progress_events"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    book_id: Mapped[str] = mapped_column(String(64), nullable=False)
    device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    sequence: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (
        UniqueConstraint("user_id", "book_id", "device_id", "sequence", name="uq_progress_event"),
        Index("ix_progress_event_lookup", "user_id", "book_id", "device_id"),
    )


class ListeningEvent(Base):
    __tablename__ = "listening_events"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    event_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    lesson_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lessons.id"), nullable=False)
    lesson_version_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    intervals: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    last_position: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    device_id: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    sequence: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class ListeningProgress(Base):
    """Merged interval union per (user, lesson_version); replacing audio version starts fresh."""
    __tablename__ = "listening_progress"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    lesson_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lessons.id"), nullable=False)
    lesson_version_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    intervals: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    listened_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    last_position: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    marked_listened: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (
        UniqueConstraint("user_id", "lesson_version_id", name="uq_listen_user_version"),
    )


class Share(Base):
    __tablename__ = "shares"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(16), nullable=False)  # book|lesson|note|quiz_result
    resource_id: Mapped[str] = mapped_column(String(64), nullable=False)
    snapshot: Mapped[dict | None] = mapped_column(JSONB)  # public snapshot for notes
    revoked_at: Mapped[datetime | None] = mapped_column(ts())
    expires_at: Mapped[datetime | None] = mapped_column(ts())
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


class ShareEvent(Base):
    __tablename__ = "share_events"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    share_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("shares.id"), nullable=False)
    event: Mapped[str] = mapped_column(String(16), nullable=False)  # created|opened|started
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_share_events_share", "share_id", "event"),)


class AuditLog(Base):
    """Publish/offline/role-change/disable records; never stores secrets or private content."""
    __tablename__ = "audit_logs"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    actor_type: Mapped[str] = mapped_column(String(8), nullable=False)  # admin|user|system
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    object_type: Mapped[str] = mapped_column(String(32), nullable=False)
    object_id: Mapped[str] = mapped_column(String(64), nullable=False)
    summary: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (Index("ix_audit_created", "created_at"),)


class PublishRun(Base):
    """Idempotency registry for book publishing."""
    __tablename__ = "publish_runs"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    idempotency_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    result: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)


# ================= V2.4 additions =================


class Insight(Base):
    """精读观点：每个观点回答一个具体问题，来源锚定同书章版本。"""
    __tablename__ = "insights"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    question: Mapped[str] = mapped_column(String(256), nullable=False)
    judgment: Mapped[str] = mapped_column(Text, nullable=False, default="")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")   # 解释
    case_text: Mapped[str] = mapped_column(Text, nullable=False, default="")  # 案例与适用边界
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="published")
    # sources: [{chapter_version_id, block_id, start, end, quote, order}]
    sources: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (
        UniqueConstraint("book_id", "order", name="uq_insight_book_order"),
        Index("ix_insights_book", "book_id", "order"),
    )


class SyncOperation(Base):
    """(user, operation_id) 联合去重：同 ID 同载荷返回原结果，同 ID 不同载荷拒绝写入。"""
    __tablename__ = "sync_operations"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    operation_id: Mapped[str] = mapped_column(String(64), nullable=False)
    scope: Mapped[str] = mapped_column(String(32), nullable=False)  # reading|insights|listening
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    result: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    result_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(ts(), default=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "operation_id", name="uq_sync_op"),)


class InsightsProgress(Base):
    """精读进度：独立于原文进度保存当前观点与版本。"""
    __tablename__ = "insights_progress"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    book_id: Mapped[str] = mapped_column(String(64), ForeignKey("books.id"), nullable=False)
    insight_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("insights.id"))
    last_sequence: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
    __table_args__ = (UniqueConstraint("user_id", "book_id", name="uq_insights_progress"),)


class HomeActivity(Base):
    """首页最近主动活动：只认 primary/continue_here/主动精读/主动听讲，lookup 永不写入。"""
    __tablename__ = "home_activity"
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="reading")  # reading|insights|listening
    target: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    summary: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(ts(), default=utcnow, onupdate=utcnow)
