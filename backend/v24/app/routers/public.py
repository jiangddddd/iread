"""Public content endpoints: categories, books, chapters, map, outline, lessons, playback tickets."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..deps import get_db
from ..errors import not_found, err
from ..models import (
    Book, Category, Chapter, ChapterRevision, Insight, Lesson, LessonVersion,
    Quiz, QuizVersion,
)
from ..security import decode_access_token

router = APIRouter()


def _category_names(db: Session) -> dict[uuid.UUID, str]:
    return {c.id: c.name for c in db.execute(select(Category)).scalars().all()}


def _book_dict(db: Session, book: Book, cat_names: dict) -> dict:
    chapters = db.execute(select(Chapter).where(Chapter.book_id == book.id)).scalars().all()
    lessons = db.execute(
        select(Lesson).where(Lesson.book_id == book.id, Lesson.status == "published")
    ).scalars().all()
    quizzes = db.execute(
        select(Quiz).where(Quiz.book_id == book.id, Quiz.status == "published")
    ).scalars().all()
    cats = [cat_names.get(uuid.UUID(cid)) for cid in book.category_ids if _valid_uuid(cid)]
    cats = [c for c in cats if c]
    primary = cat_names.get(book.primary_category_id) if book.primary_category_id else (cats[0] if cats else None)
    tags = []
    if book.is_editors_pick:
        tags.append("编辑推荐")
    if lessons:  # no misleading badge when the book has no intensive-reading lessons
        tags.append("含精读")
    if quizzes:
        tags.append("可闯关")
    return {
        "id": book.id,
        "title": book.title,
        "author": book.author,
        "category": primary,
        "categories": cats,
        "description": book.description,
        "long_description": book.long_description,
        "chapters": len(chapters),
        "lessons": len(lessons),
        "rating": book.rating,
        "readers": book.readers,
        "color": book.color,
        "accent": book.accent,
        "mark": book.mark,
        "tags": tags,
        "new": book.is_new,
        "status": book.status,
        "published_revision_id": str(book.published_revision_id) if book.published_revision_id else None,
    }


def _valid_uuid(v) -> bool:
    try:
        uuid.UUID(str(v))
        return True
    except (ValueError, TypeError):
        return False


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.execute(
        select(Category).where(Category.enabled.is_(True)).order_by(Category.sort_order, Category.name)
    ).scalars().all()
    by_id = {c.id: c for c in cats}
    items = []
    for c in cats:
        if c.parent_id is None or c.parent_id not in by_id:
            items.append({"id": str(c.id), "name": c.name, "slug": c.slug, "parent_id": None, "children": []})
    for c in cats:
        if c.parent_id in by_id:
            parent = next(i for i in items if i["id"] == str(c.parent_id))
            parent["children"].append({"id": str(c.id), "name": c.name, "slug": c.slug, "parent_id": str(c.parent_id)})
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.get("/books")
def list_books(search: str | None = None, category: str | None = None,
               sort: str = Query("recommend", pattern="^(recommend|latest)$"),
               page: int = Query(1, ge=1),
               page_size: int = Query(20, ge=1, le=100),
               db: Session = Depends(get_db)):
    q = select(Book).where(Book.status == "published")
    if search:
        like = f"%{search}%"
        q = q.where((Book.title.ilike(like)) | (Book.author.ilike(like)))
    books = db.execute(q).scalars().all()
    cat_names = _category_names(db)
    if category:
        books = [b for b in books
                 if cat_names.get(b.primary_category_id) == category
                 or category in [cat_names.get(uuid.UUID(cid)) for cid in b.category_ids if _valid_uuid(cid)]]
    if sort == "recommend":
        books.sort(key=lambda b: float(b.rating or 0), reverse=True)
    else:
        books.sort(key=lambda b: b.published_at or b.created_at, reverse=True)
    total = len(books)
    items = [_book_dict(db, b, cat_names) for b in books[(page - 1) * page_size: page * page_size]]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def _published_book(db: Session, book_id: str) -> Book:
    book = db.get(Book, book_id)
    if book is None or book.status != "published":
        raise not_found("书籍不存在或已下架")
    return book


@router.get("/books/{book_id}")
def get_book(book_id: str, db: Session = Depends(get_db)):
    book = _published_book(db, book_id)
    return _book_dict(db, book, _category_names(db))


@router.get("/books/{book_id}/chapters")
def get_book_chapters(book_id: str, db: Session = Depends(get_db)):
    _published_book(db, book_id)
    chapters = db.execute(
        select(Chapter).where(Chapter.book_id == book_id).order_by(Chapter.order)
    ).scalars().all()
    items = [{
        "id": str(c.id), "title": c.title, "order": c.order, "unit": c.unit,
        "estimated_minutes": c.estimated_minutes,
    } for c in chapters]
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.get("/books/{book_id}/map")
def get_book_map(book_id: str, db: Session = Depends(get_db)):
    book = _published_book(db, book_id)
    return {"book_id": book_id, **(book.map_json or {"units": []})}


@router.get("/books/{book_id}/outline")
def get_book_outline(book_id: str, db: Session = Depends(get_db)):
    book = _published_book(db, book_id)
    return {"book_id": book_id, "outline": book.outline_json.get("outline", []) if book.outline_json else []}


@router.get("/books/{book_id}/insights")
def get_book_insights(book_id: str, db: Session = Depends(get_db)):
    """V2.4 观点目录：仅已发布图书的已发布观点，按 order 稳定排序；无观点返回空集合。"""
    _published_book(db, book_id)
    rows = db.execute(
        select(Insight).where(Insight.book_id == book_id,
                              Insight.status == "published").order_by(Insight.order)
    ).scalars().all()
    has_audio = db.execute(
        select(Lesson.id).where(Lesson.book_id == book_id,
                                Lesson.status == "published").limit(1)
    ).first() is not None
    return {
        "book_id": book_id,
        "has_audio": has_audio,
        "items": [{
            "id": str(i.id),
            "order": i.order,
            "question": i.question,
            "judgment": i.judgment,
            "content": i.content,
            "case_text": i.case_text,
            "sources": i.sources or [],
            "audio_available": False,  # 观点级音频片段（lesson_segments）尚未配置
        } for i in rows],
        "total": len(rows),
    }


@router.get("/chapters/{chapter_id}")
def get_chapter(chapter_id: str, revision_id: str | None = None, db: Session = Depends(get_db)):
    try:
        cid = uuid.UUID(chapter_id)
    except (ValueError, TypeError):
        raise not_found("章节不存在")
    ch = db.get(Chapter, cid)
    if ch is None:
        raise not_found("章节不存在")
    book = db.get(Book, ch.book_id)
    if book is None or book.status != "published":
        raise not_found("章节不存在或已下架")
    rev_id = ch.published_revision_id
    if revision_id:
        try:
            rev_id = uuid.UUID(revision_id)
        except (ValueError, TypeError):
            raise not_found("章节版本不存在")
    rev = db.get(ChapterRevision, rev_id) if rev_id else None
    if rev is None or rev.chapter_id != ch.id:
        raise not_found("章节版本不存在")
    return {
        "id": str(ch.id),
        "revision_id": str(rev.id),
        "title": ch.title,
        "blocks": rev.blocks,
    }


def _published_lesson(db: Session, lesson_id: str) -> Lesson:
    try:
        lid = uuid.UUID(lesson_id)
    except (ValueError, TypeError):
        raise not_found("课时不存在")
    lesson = db.get(Lesson, lid)
    if lesson is None or lesson.status != "published":
        raise not_found("课时不存在或未发布")
    book = db.get(Book, lesson.book_id)
    if book is None or book.status != "published":
        raise not_found("课时不存在或已下架")
    return lesson


@router.get("/lessons/{lesson_id}")
def get_lesson(lesson_id: str, db: Session = Depends(get_db)):
    lesson = _published_lesson(db, lesson_id)
    lv = db.get(LessonVersion, lesson.published_version_id)
    if lv is None:
        raise not_found("课时版本不存在")
    return {
        "id": str(lesson.id),
        "book_id": lesson.book_id,
        "title": lesson.title,
        "order": lesson.order,
        "script": lv.script,
        "outline": lv.outline,
        "duration_seconds": lv.duration_seconds,  # real duration measured from the audio file
        "version_id": str(lv.id),
        # published media is only reachable through a short-lived playback ticket
        "media_url": f"/api/v1/lessons/{lesson.id}/playback-ticket",
    }


@router.post("/lessons/{lesson_id}/playback-ticket")
def playback_ticket(lesson_id: str, request: Request, db: Session = Depends(get_db)):
    """Guests and logged-in users both get a signed media URL valid <= 5 minutes."""
    lesson = _published_lesson(db, lesson_id)
    lv = db.get(LessonVersion, lesson.published_version_id)
    if lv is None or lv.audio_status != "ready" or not lv.audio_file:
        raise not_found("音频不可用")
    token = sign_media_token(str(lv.id), settings.MEDIA_TICKET_TTL_SECONDS)
    return {
        "url": f"/api/v1/media/{token}",
        "expires_in": min(settings.MEDIA_TICKET_TTL_SECONDS, 300),
        "duration_seconds": lv.duration_seconds,
    }


# ---- signed media tickets (HMAC, short-lived; no permanent private URLs) ----

import hashlib
import hmac
import time


def sign_media_token(version_id: str, ttl: int) -> str:
    exp = int(time.time()) + min(ttl, 300)
    payload = f"{version_id}.{exp}"
    sig = hmac.new(settings.JWT_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def verify_media_token(token: str) -> str:
    parts = token.split(".")
    if len(parts) != 3:
        raise not_found("媒体凭证无效")
    version_id, exp, sig = parts
    expected = hmac.new(settings.JWT_SECRET.encode(), f"{version_id}.{exp}".encode(),
                        hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected) or int(exp) < int(time.time()):
        raise not_found("媒体凭证无效或已过期")
    return version_id


from fastapi.responses import FileResponse


@router.get("/media/{token}")
def serve_media(token: str, db: Session = Depends(get_db)):
    version_id = verify_media_token(token)
    lv = db.get(LessonVersion, uuid.UUID(version_id))
    if lv is None or not lv.audio_file:
        raise not_found("媒体不存在")
    import os
    path = os.path.join(settings.MEDIA_DIR, lv.audio_file)
    if not os.path.isfile(path):
        raise not_found("媒体文件不存在")
    import mimetypes
    media_type = mimetypes.guess_type(lv.audio_file)[0] or "application/octet-stream"
    return FileResponse(path, media_type=media_type, filename=lv.audio_file)
