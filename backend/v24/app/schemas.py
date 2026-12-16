"""Pydantic request schemas (response payloads are serialized dicts)."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    username: str
    password: str
    nickname: str = Field(min_length=1, max_length=64)


class LoginIn(BaseModel):
    username: str
    password: str


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=1)


class LogoutIn(BaseModel):
    refresh_token: str = Field(min_length=1)


class MePatchIn(BaseModel):
    nickname: Optional[str] = None
    avatar_url: Optional[str] = None
    expected_version: Optional[int] = None


class ShelfPutIn(BaseModel):
    status: Literal["want", "reading", "done"]


NOTE_TYPES = ("highlight", "reading", "lesson", "official", "free")


class NoteCreateIn(BaseModel):
    book_id: str
    client_note_id: Optional[str] = None  # V2.4：本地 ID 创建去重
    type: Literal["highlight", "reading", "lesson", "official", "free"]
    content: str = Field(min_length=1)
    quote: Optional[str] = None
    chapter_id: Optional[str] = None
    chapter_version_id: Optional[str] = None
    block_id: Optional[str] = None
    anchor_start: Optional[int] = None
    anchor_end: Optional[int] = None
    lesson_id: Optional[str] = None


class NotePatchIn(BaseModel):
    content: str = Field(min_length=1)
    expected_version: int


class NoteDeleteIn(BaseModel):
    expected_version: Optional[int] = None  # 旧客户端可省略；V2.4 客户端应携带


class AnchorIn(BaseModel):
    block_id: str
    offset: int = 0


class AnchorV24(BaseModel):
    """V2.4 文字锚点：章版本 + 块 + 码点偏移（左闭右开）。"""
    chapter_version_id: Optional[str] = None
    block_id: Optional[str] = None
    offset: Optional[int] = None
    offset_unit: str = "unicode_code_point"


class ReadingProgressIn(BaseModel):
    """V2.4 阅读进度写入；兼容一期字段（chapter_version_id / max_position / marked_complete）。"""
    operation_id: Optional[str] = None
    device_id: str = Field(min_length=1)
    sequence: int = Field(ge=0, le=9007199254740991)
    expected_version: int
    expected_activity_version: Optional[int] = None
    book_id: str
    revision_id: Optional[str] = None
    mode: str = "primary"           # primary|lookup|preview；lookup 拒绝写入
    intent: Optional[str] = None    # continue_here 等
    chapter_version_id: Optional[str] = None  # 一期字段
    anchor: Optional[AnchorV24] = None
    max_position: int = 0           # 一期字段
    marked_complete: bool = False


class InsightsProgressIn(BaseModel):
    operation_id: Optional[str] = None
    book_id: str
    insight_id: str
    mode: str = "primary"
    intent: Optional[str] = None
    expected_version: int
    expected_activity_version: Optional[int] = None
    device_id: str = Field(min_length=1)
    sequence: int = Field(default=0, ge=0, le=9007199254740991)


class ListeningEventIn(BaseModel):
    lesson_id: str
    lesson_version_id: str
    event_id: str = Field(min_length=1)
    intervals: list[list[float]] = []
    last_position: float = 0.0
    device_id: str = Field(min_length=1)
    sequence: int = Field(ge=0, le=9007199254740991)


class AttemptAnswersIn(BaseModel):
    answers: dict[str, int]


class AttemptSubmitIn(BaseModel):
    answers: dict[str, int]
    idempotency_key: str = Field(min_length=1)


class ShareCreateIn(BaseModel):
    resource_type: Literal["book", "lesson", "note", "quiz_result", "insight"]
    resource_id: str


# ---- admin schemas ----

class CategoryCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    slug: str = Field(min_length=1, max_length=64)
    parent_id: Optional[str] = None
    enabled: bool = True
    sort_order: int = 0


class CategoryPatchIn(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None
    sort_order: Optional[int] = None


class BookCreateIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)  # stable slug
    title: str
    author: str
    category: Optional[str] = None      # primary category slug or name
    categories: list[str] = []
    description: str = ""
    long_description: str = ""
    rating: str = "0.0"
    readers: str = "0"
    color: str = "#173f35"
    accent: str = "#d6e5a8"
    mark: str = "书"
    tags: list[str] = []
    new: bool = False


class BookPatchIn(BaseModel):
    expected_version: int
    title: Optional[str] = None
    author: Optional[str] = None
    category: Optional[str] = None
    categories: Optional[list[str]] = None
    description: Optional[str] = None
    long_description: Optional[str] = None
    rating: Optional[str] = None
    readers: Optional[str] = None
    color: Optional[str] = None
    accent: Optional[str] = None
    mark: Optional[str] = None
    tags: Optional[list[str]] = None
    new: Optional[bool] = None


class ChapterCreateIn(BaseModel):
    title: str
    order: int
    unit: str = ""
    estimated_minutes: int = 0
    blocks: list[dict] = []


class ChapterPatchIn(BaseModel):
    title: Optional[str] = None
    order: Optional[int] = None
    unit: Optional[str] = None
    estimated_minutes: Optional[int] = None
    blocks: Optional[list[dict]] = None


class MapPutIn(BaseModel):
    units: list[dict]


class OutlinePutIn(BaseModel):
    outline: list[dict]


class LessonCreateIn(BaseModel):
    book_id: str
    title: str
    order: int
    script: str = ""
    outline: list[dict] = []
    audio: Optional[str] = None  # name of generated sample audio file
    duration_seconds: Optional[float] = None


class LessonPatchIn(BaseModel):
    title: Optional[str] = None
    order: Optional[int] = None
    script: Optional[str] = None
    outline: Optional[list[dict]] = None
    audio: Optional[str] = None
    duration_seconds: Optional[float] = None


class PublishIn(BaseModel):
    revision_id: str
    idempotency_key: str = Field(min_length=1)


class RolePatchIn(BaseModel):
    role: Literal["editor", "publisher", "super_admin"]
