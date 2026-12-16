"""Admin console API: independent admin sessions, categories, books, chapters, map/outline,
lessons, publish/offline, user summary, role management, audit logs."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..deps import current_admin, get_db, rate_limit, require_role
from ..errors import bad_request, conflict, err, forbidden, not_found, unauthorized
from ..models import (
    AdminUser, AuditLog, Book, BookRevision, Category, Chapter, ChapterRevision,
    Lesson, LessonVersion, PublishRun, Quiz, QuizVersion, RefreshToken, User,
    UserExp, Note,
)
from ..routers.auth import _admin_payload, _issue_pair
from ..schemas import (
    BookCreateIn, BookPatchIn, CategoryCreateIn, CategoryPatchIn, ChapterCreateIn,
    ChapterPatchIn, LessonCreateIn, LessonPatchIn, LoginIn, MapPutIn, OutlinePutIn,
    PublishIn, RolePatchIn,
)
from ..security import hash_password, verify_password

router = APIRouter()


def _audit(db: Session, admin: AdminUser | None, action: str, object_type: str,
           object_id: str, summary: str) -> None:
    db.add(AuditLog(
        actor_type="admin" if admin else "system",
        actor_id=str(admin.id) if admin else "system",
        action=action, object_type=object_type, object_id=object_id, summary=summary,
    ))


def _uuid(v, field="id"):
    try:
        return uuid.UUID(v)
    except (ValueError, TypeError):
        raise not_found("资源不存在")


# ---------- admin auth ----------

@router.post("/auth/login", dependencies=[Depends(rate_limit("admin_login", 20, 60))])
def admin_login(body: LoginIn, db: Session = Depends(get_db)):
    admin = db.execute(select(AdminUser).where(AdminUser.username == body.username)).scalar_one_or_none()
    if admin is None or not verify_password(body.password, admin.password_hash):
        raise unauthorized("用户名或密码不正确")
    resp = _issue_pair(db, "admin", admin.id, _admin_payload(admin), admin.role)
    db.commit()
    return resp


# ---------- categories ----------

def _cat_dict(db: Session, c: Category) -> dict:
    return {"id": str(c.id), "name": c.name, "slug": c.slug,
            "parent_id": str(c.parent_id) if c.parent_id else None,
            "enabled": c.enabled, "sort_order": c.sort_order}


@router.get("/categories")
def admin_list_categories(db: Session = Depends(get_db), admin: AdminUser = Depends(current_admin)):
    cats = db.execute(select(Category).order_by(Category.sort_order, Category.name)).scalars().all()
    items = [_cat_dict(db, c) for c in cats]
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.post("/categories", status_code=201)
def admin_create_category(body: CategoryCreateIn, db: Session = Depends(get_db),
                          admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    parent = None
    if body.parent_id:
        parent = db.get(Category, _uuid(body.parent_id, "parent_id"))
        if parent is None:
            raise not_found("父分类不存在")
        if parent.parent_id is not None:
            raise err(422, "VALIDATION_ERROR", "分类最多两级", {"parent_id": ["父分类必须是顶级分类"]})
    if db.execute(select(Category).where(Category.slug == body.slug)).scalar_one_or_none():
        raise conflict("SLUG_TAKEN", "slug 已被占用", {"slug": body.slug})
    c = Category(name=body.name, slug=body.slug,
                 parent_id=parent.id if parent else None,
                 enabled=body.enabled, sort_order=body.sort_order)
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("NAME_TAKEN", "同级分类名称重复", {"name": body.name})
    _audit(db, admin, "category.create", "category", str(c.id), f"创建分类 {c.name}")
    db.commit()
    db.refresh(c)
    return _cat_dict(db, c)


@router.patch("/categories/{cat_id}")
def admin_patch_category(cat_id: str, body: CategoryPatchIn, db: Session = Depends(get_db),
                         admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    c = db.get(Category, _uuid(cat_id))
    if c is None:
        raise not_found("分类不存在")
    if body.name is not None:
        c.name = body.name
    if body.enabled is not None:
        c.enabled = body.enabled  # disabling a category never unpublishes books
    if body.sort_order is not None:
        c.sort_order = body.sort_order
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("NAME_TAKEN", "同级分类名称重复", {"name": body.name})
    _audit(db, admin, "category.update", "category", str(c.id), f"更新分类 {c.name}")
    db.commit()
    return _cat_dict(db, c)


@router.delete("/categories/{cat_id}")
def admin_delete_category(cat_id: str, db: Session = Depends(get_db),
                          admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    c = db.get(Category, _uuid(cat_id))
    if c is None:
        raise not_found("分类不存在")
    if db.execute(select(Category).where(Category.parent_id == c.id)).scalar_one_or_none():
        raise conflict("HAS_CHILDREN", "分类存在子分类，无法删除")
    linked = db.execute(select(Book).where(Book.primary_category_id == c.id)).scalars().all()
    others = [b for b in db.execute(select(Book)).scalars().all() if str(c.id) in (b.category_ids or [])]
    if linked or others:
        raise conflict("HAS_BOOKS", "分类下仍有关联书籍，无法删除",
                       {"book_ids": [b.id for b in linked + others]})
    db.delete(c)
    _audit(db, admin, "category.delete", "category", str(c.id), f"删除分类 {c.name}")
    db.commit()
    return {"ok": True}


# ---------- books ----------

def _new_draft_revision(db: Session, book: Book, admin: AdminUser | None) -> BookRevision:
    """Snapshot the current draft head (metadata + map + outline + content version ids)."""
    chapters = db.execute(select(Chapter).where(Chapter.book_id == book.id)).scalars().all()
    lessons = db.execute(select(Lesson).where(Lesson.book_id == book.id)).scalars().all()
    quizzes = db.execute(select(Quiz).where(Quiz.book_id == book.id)).scalars().all()
    rev = BookRevision(book_id=book.id, kind="draft", created_by=admin.id if admin else None,
                       snapshot={
                           "title": book.title, "author": book.author,
                           "description": book.description, "long_description": book.long_description,
                           "rating": book.rating, "readers": book.readers,
                           "color": book.color, "accent": book.accent, "mark": book.mark,
                           "primary_category_id": str(book.primary_category_id) if book.primary_category_id else None,
                           "category_ids": book.category_ids, "map": book.map_json,
                           "outline": book.outline_json,
                           "chapters": [{"id": str(c.id), "revision_id": str(c.draft_revision_id)}
                                        for c in chapters],
                           "lessons": [{"id": str(l.id), "version_id": str(l.draft_version_id)}
                                       for l in lessons],
                           "quizzes": [{"id": str(q.id), "version_id": str(q.published_version_id)}
                                       for q in quizzes],
                       })
    db.add(rev)
    db.flush()
    return rev


def _resolve_category(db: Session, name_or_slug: str | None):
    if not name_or_slug:
        return None
    return db.execute(
        select(Category).where((Category.slug == name_or_slug) | (Category.name == name_or_slug))
    ).scalar_one_or_none()


def _book_admin_dict(db: Session, book: Book) -> dict:
    return {
        "id": book.id, "title": book.title, "author": book.author,
        "status": book.status, "version": book.version,
        "description": book.description, "long_description": book.long_description,
        "rating": book.rating, "readers": book.readers,
        "color": book.color, "accent": book.accent, "mark": book.mark,
        "is_editors_pick": book.is_editors_pick, "is_new": book.is_new,
        "primary_category_id": str(book.primary_category_id) if book.primary_category_id else None,
        "category_ids": book.category_ids,
        "published_revision_id": str(book.published_revision_id) if book.published_revision_id else None,
        "published_at": book.published_at.isoformat() if book.published_at else None,
    }


@router.get("/books")
def admin_list_books(db: Session = Depends(get_db), admin: AdminUser = Depends(current_admin)):
    books = db.execute(select(Book).order_by(Book.created_at)).scalars().all()
    items = [_book_admin_dict(db, b) for b in books]
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.post("/books", status_code=201)
def admin_create_book(body: BookCreateIn, db: Session = Depends(get_db),
                      admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    if db.get(Book, body.id):
        raise conflict("BOOK_EXISTS", "书目 slug 已存在", {"id": body.id})
    primary = _resolve_category(db, body.category)
    cat_ids = []
    for name in body.categories or ([body.category] if body.category else []):
        c = _resolve_category(db, name)
        if c and str(c.id) not in cat_ids:
            cat_ids.append(str(c.id))
    book = Book(id=body.id, title=body.title, author=body.author,
                primary_category_id=primary.id if primary else None,
                category_ids=cat_ids,
                description=body.description, long_description=body.long_description,
                rating=body.rating, readers=body.readers, color=body.color,
                accent=body.accent, mark=body.mark,
                is_editors_pick="编辑推荐" in (body.tags or []), is_new=body.new,
                status="draft")
    db.add(book)
    db.flush()
    _new_draft_revision(db, book, admin)
    _audit(db, admin, "book.create", "book", book.id, f"创建草稿书籍《{book.title}》")
    db.commit()
    return _book_admin_dict(db, book)


@router.get("/books/{book_id}")
def admin_get_book(book_id: str, db: Session = Depends(get_db), admin: AdminUser = Depends(current_admin)):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    return _book_admin_dict(db, book)


def _latest_draft_revision(db: Session, book: Book) -> BookRevision | None:
    return db.execute(
        select(BookRevision).where(BookRevision.book_id == book.id, BookRevision.kind == "draft")
        .order_by(BookRevision.created_at.desc())
    ).scalars().first()


@router.patch("/books/{book_id}")
def admin_patch_book(book_id: str, body: BookPatchIn, db: Session = Depends(get_db),
                     admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    if body.expected_version != book.version:
        raise conflict("VERSION_CONFLICT", "版本冲突，请刷新后重试",
                       {"current_version": book.version})
    if body.title is not None:
        book.title = body.title
    if body.author is not None:
        book.author = body.author
    if body.description is not None:
        book.description = body.description
    if body.long_description is not None:
        book.long_description = body.long_description
    if body.rating is not None:
        book.rating = body.rating
    if body.readers is not None:
        book.readers = body.readers
    if body.color is not None:
        book.color = body.color
    if body.accent is not None:
        book.accent = body.accent
    if body.mark is not None:
        book.mark = body.mark
    if body.new is not None:
        book.is_new = body.new
    if body.tags is not None:
        book.is_editors_pick = "编辑推荐" in body.tags
    if body.category is not None:
        cat = _resolve_category(db, body.category)
        if cat is None:
            raise err(422, "VALIDATION_ERROR", "分类不存在", {"category": [body.category]})
        book.primary_category_id = cat.id
    if body.categories is not None:
        ids = []
        for name in body.categories:
            c = _resolve_category(db, name)
            if c and str(c.id) not in ids:
                ids.append(str(c.id))
        book.category_ids = ids
    book.version += 1
    _new_draft_revision(db, book, admin)
    _audit(db, admin, "book.update", "book", book.id, f"更新书籍元数据 v{book.version}")
    db.commit()
    return _book_admin_dict(db, book)


# ---------- chapters ----------

def _validate_blocks(blocks: list) -> None:
    for b in blocks:
        if not isinstance(b, dict) or "id" not in b or b.get("type") != "paragraph" or "text" not in b:
            raise err(422, "VALIDATION_ERROR", "正文块格式不正确",
                      {"blocks": ["每块需包含 id、type=paragraph、text"]})


def _chapter_dict(ch: Chapter) -> dict:
    return {
        "id": str(ch.id), "book_id": ch.book_id, "title": ch.title, "order": ch.order,
        "unit": ch.unit, "estimated_minutes": ch.estimated_minutes,
        "draft_revision_id": str(ch.draft_revision_id) if ch.draft_revision_id else None,
        "published_revision_id": str(ch.published_revision_id) if ch.published_revision_id else None,
    }


@router.post("/books/{book_id}/chapters", status_code=201)
def admin_create_chapter(book_id: str, body: ChapterCreateIn, db: Session = Depends(get_db),
                         admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    _validate_blocks(body.blocks)
    ch = Chapter(book_id=book_id, title=body.title, order=body.order,
                 unit=body.unit, estimated_minutes=body.estimated_minutes)
    db.add(ch)
    db.flush()
    rev = ChapterRevision(chapter_id=ch.id, version=1, blocks=body.blocks)
    db.add(rev)
    db.flush()
    ch.draft_revision_id = rev.id
    book.version += 1
    _new_draft_revision(db, book, admin)
    db.commit()
    return _chapter_dict(ch)


@router.patch("/chapters/{chapter_id}")
def admin_patch_chapter(chapter_id: str, body: ChapterPatchIn, db: Session = Depends(get_db),
                        admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    ch = db.get(Chapter, _uuid(chapter_id))
    if ch is None:
        raise not_found("章节不存在")
    book = db.get(Book, ch.book_id)
    if body.title is not None:
        ch.title = body.title
    if body.order is not None:
        ch.order = body.order
    if body.unit is not None:
        ch.unit = body.unit
    if body.estimated_minutes is not None:
        ch.estimated_minutes = body.estimated_minutes
    if body.blocks is not None:
        _validate_blocks(body.blocks)
        draft = db.get(ChapterRevision, ch.draft_revision_id) if ch.draft_revision_id else None
        # never overwrite a published revision in place: fork a new draft revision
        if draft is None or ch.published_revision_id == ch.draft_revision_id:
            next_ver = (draft.version if draft else 0) + 1
            draft = ChapterRevision(chapter_id=ch.id, version=next_ver, blocks=body.blocks)
            db.add(draft)
            db.flush()
            ch.draft_revision_id = draft.id
        else:
            draft.blocks = body.blocks  # unsaved draft, safe to edit
    if book:
        book.version += 1
        _new_draft_revision(db, book, admin)
    db.commit()
    return _chapter_dict(ch)


# ---------- map / outline ----------

def _validate_map_refs(db: Session, book_id: str, units: list) -> None:
    chapter_ids = {str(c.id) for c in db.execute(select(Chapter).where(Chapter.book_id == book_id)).scalars().all()}
    lesson_ids = {str(l.id) for l in db.execute(select(Lesson).where(Lesson.book_id == book_id)).scalars().all()}
    quiz_ids = {str(q.id) for q in db.execute(select(Quiz).where(Quiz.book_id == book_id)).scalars().all()}
    pools = {"chapter": chapter_ids, "lesson": lesson_ids, "quiz": quiz_ids}
    for u in units:
        for node in u.get("nodes", []):
            ref_type, ref = node.get("type"), node.get("ref")
            if ref_type in pools and ref not in pools[ref_type]:
                raise err(422, "VALIDATION_ERROR", "地图节点引用了不属于该书的内容",
                          {"ref": ref, "type": ref_type})


def _validate_outline_depth(nodes: list, depth: int = 1) -> None:
    if depth > 3:
        raise err(422, "VALIDATION_ERROR", "大纲最多三层", {"depth": depth})
    for n in nodes:
        _validate_outline_depth(n.get("children", []), depth + 1)


@router.put("/books/{book_id}/map")
def admin_put_map(book_id: str, body: MapPutIn, db: Session = Depends(get_db),
                  admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    _validate_map_refs(db, book_id, body.units)
    book.map_json = {"units": body.units}
    book.version += 1
    _new_draft_revision(db, book, admin)
    db.commit()
    return {"book_id": book_id, "units": body.units}


@router.put("/books/{book_id}/outline")
def admin_put_outline(book_id: str, body: OutlinePutIn, db: Session = Depends(get_db),
                      admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    _validate_outline_depth(body.outline)
    book.outline_json = {"outline": body.outline}
    book.version += 1
    _new_draft_revision(db, book, admin)
    db.commit()
    return {"book_id": book_id, "outline": body.outline}


# ---------- lessons ----------

def _lesson_dict(l: Lesson, db: Session) -> dict:
    lv = db.get(LessonVersion, l.draft_version_id) if l.draft_version_id else None
    return {
        "id": str(l.id), "book_id": l.book_id, "title": l.title, "order": l.order,
        "status": l.status, "version": l.version,
        "draft_version_id": str(l.draft_version_id) if l.draft_version_id else None,
        "published_version_id": str(l.published_version_id) if l.published_version_id else None,
        "audio_status": lv.audio_status if lv else "none",
        "duration_seconds": lv.duration_seconds if lv else 0.0,
        "script": lv.script if lv else "",
        "outline": lv.outline if lv else [],
    }


def _audio_meta(file_name: str | None) -> tuple[str | None, float, str]:
    """Resolve a sample audio file to (file, duration, status); duration is measured from the file."""
    import os
    if not file_name:
        return None, 0.0, "none"
    from ..config import settings
    path = os.path.join(settings.MEDIA_DIR, file_name)
    if not os.path.isfile(path):
        return None, 0.0, "none"
    try:
        import subprocess
        out = subprocess.run(
            ["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
             "-of", "csv=p=0", path],
            capture_output=True, text=True, timeout=15)
        duration = float(out.stdout.strip())
    except Exception:
        duration = 0.0
    return file_name, duration, "ready"


@router.get("/lessons")
def admin_list_lessons(book_id: str | None = None, db: Session = Depends(get_db),
                       admin: AdminUser = Depends(current_admin)):
    q = select(Lesson)
    if book_id:
        q = q.where(Lesson.book_id == book_id)
    lessons = db.execute(q.order_by(Lesson.order)).scalars().all()
    items = [_lesson_dict(l, db) for l in lessons]
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.post("/lessons", status_code=201)
def admin_create_lesson(body: LessonCreateIn, db: Session = Depends(get_db),
                        admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    book = db.get(Book, body.book_id)
    if book is None:
        raise not_found("书籍不存在")
    l = Lesson(book_id=body.book_id, title=body.title, order=body.order)
    db.add(l)
    db.flush()
    file, duration, status = _audio_meta(body.audio)
    lv = LessonVersion(lesson_id=l.id, version=1, audio_file=file,
                       duration_seconds=body.duration_seconds if body.duration_seconds is not None else duration,
                       audio_status="ready" if file else status, script=body.script,
                       outline=body.outline)
    db.add(lv)
    db.flush()
    l.draft_version_id = lv.id
    book.version += 1
    _new_draft_revision(db, book, admin)
    db.commit()
    return _lesson_dict(l, db)


@router.patch("/lessons/{lesson_id}")
def admin_patch_lesson(lesson_id: str, body: LessonPatchIn, db: Session = Depends(get_db),
                       admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    l = db.get(Lesson, _uuid(lesson_id))
    if l is None:
        raise not_found("课时不存在")
    book = db.get(Book, l.book_id)
    if body.title is not None:
        l.title = title = body.title
    if body.order is not None:
        l.order = body.order
    content_changed = body.script is not None or body.outline is not None or body.audio is not None
    if content_changed:
        cur = db.get(LessonVersion, l.draft_version_id) if l.draft_version_id else None
        if cur is not None and l.published_version_id == l.draft_version_id:
            # audio replacement creates a new version id: old completions never carry over
            file, duration, status = _audio_meta(body.audio) if body.audio is not None else (
                cur.audio_file, cur.duration_seconds, cur.audio_status)
            new_lv = LessonVersion(
                lesson_id=l.id, version=cur.version + 1,
                audio_file=file,
                duration_seconds=(body.duration_seconds if body.duration_seconds is not None
                                  else duration) if body.audio is not None else cur.duration_seconds,
                audio_status="ready" if file else status,
                script=body.script if body.script is not None else cur.script,
                outline=body.outline if body.outline is not None else cur.outline)
            db.add(new_lv)
            db.flush()
            l.draft_version_id = new_lv.id
            l.status = "draft"
        elif cur is not None:
            if body.script is not None:
                cur.script = body.script
            if body.outline is not None:
                cur.outline = body.outline
            if body.audio is not None:
                file, duration, status = _audio_meta(body.audio)
                cur.audio_file = file
                cur.duration_seconds = body.duration_seconds if body.duration_seconds is not None else duration
                cur.audio_status = "ready" if file else status
    l.version += 1
    if book:
        book.version += 1
        _new_draft_revision(db, book, admin)
    db.commit()
    return _lesson_dict(l, db)


# ---------- publish check / publish / offline ----------

def _publish_blockers(db: Session, book: Book) -> tuple[list, list]:
    blockers, warnings = [], []
    chapters = db.execute(select(Chapter).where(Chapter.book_id == book.id)).scalars().all()
    lessons = db.execute(select(Lesson).where(Lesson.book_id == book.id)).scalars().all()
    quizzes = db.execute(select(Quiz).where(Quiz.book_id == book.id)).scalars().all()
    if not chapters:
        blockers.append({"code": "NO_CHAPTERS", "message": "没有任何章节"})
    for ch in chapters:
        rev = db.get(ChapterRevision, ch.draft_revision_id) if ch.draft_revision_id else None
        if rev is None or not rev.blocks:
            blockers.append({"code": "EMPTY_CHAPTER", "message": f"章节《{ch.title}》没有正文内容"})
    for l in lessons:
        lv = db.get(LessonVersion, l.draft_version_id) if l.draft_version_id else None
        if lv is None or lv.audio_status != "ready" or not lv.audio_file:
            blockers.append({"code": "AUDIO_NOT_READY", "message": f"课时《{l.title}》没有 ready 音频"})
        if lv is None or not (lv.script or "").strip():
            blockers.append({"code": "EMPTY_SCRIPT", "message": f"课时《{l.title}》讲解稿为空"})
    if not (book.map_json or {}).get("units"):
        warnings.append({"code": "NO_MAP", "message": "尚未配置阅读地图"})
    if not (book.outline_json or {}).get("outline"):
        warnings.append({"code": "NO_OUTLINE", "message": "尚未配置大纲"})
    if not quizzes:
        warnings.append({"code": "NO_QUIZ", "message": "没有闯关关卡"})
    return blockers, warnings


@router.get("/books/{book_id}/publish-check")
def admin_publish_check(book_id: str, db: Session = Depends(get_db),
                        admin: AdminUser = Depends(current_admin)):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    blockers, warnings = _publish_blockers(db, book)
    draft = _latest_draft_revision(db, book)
    return {
        "book_id": book_id,
        "can_publish": not blockers,
        "blockers": blockers,
        "warnings": warnings,
        "draft_revision_id": str(draft.id) if draft else None,
    }


@router.post("/books/{book_id}/publish")
def admin_publish_book(book_id: str, body: PublishIn, db: Session = Depends(get_db),
                       admin: AdminUser = Depends(require_role("publisher", "super_admin"))):
    book = db.execute(select(Book).where(Book.id == book_id).with_for_update()).scalar_one_or_none()
    if book is None:
        raise not_found("书籍不存在")
    # idempotent: same key returns the previous result
    run = db.execute(
        select(PublishRun).where(PublishRun.idempotency_key == body.idempotency_key)
    ).scalar_one_or_none()
    if run:
        return run.result
    draft = _latest_draft_revision(db, book)
    if draft is None or str(draft.id) != body.revision_id:
        raise conflict("REVISION_MISMATCH", "revision_id 不是当前草稿版本，请重新拉取后再发布",
                       {"current_draft_revision_id": str(draft.id) if draft else None})
    # re-validate at submit time; on failure the old published version stays untouched
    blockers, warnings = _publish_blockers(db, book)
    if blockers:
        result = {"published": False, "book_id": book_id, "blockers": blockers,
                  "warnings": warnings,
                  "published_revision_id": str(book.published_revision_id) if book.published_revision_id else None}
        db.add(PublishRun(idempotency_key=body.idempotency_key, book_id=book_id, result=result))
        db.commit()
        raise conflict("PUBLISH_BLOCKED", "发布校验未通过，已保留旧版", result)

    # atomic switch: freeze content versions onto the published pointers
    chapters = db.execute(select(Chapter).where(Chapter.book_id == book.id)).scalars().all()
    for ch in chapters:
        ch.published_revision_id = ch.draft_revision_id
    lessons = db.execute(select(Lesson).where(Lesson.book_id == book.id)).scalars().all()
    for l in lessons:
        l.published_version_id = l.draft_version_id
        l.status = "published"
    quizzes = db.execute(select(Quiz).where(Quiz.book_id == book.id)).scalars().all()
    for q in quizzes:
        if q.published_version_id:
            q.status = "published"
    draft.kind = "published"
    book.published_revision_id = draft.id
    book.status = "published"
    book.published_at = datetime.now(timezone.utc)
    result = {"published": True, "book_id": book_id,
              "published_revision_id": str(draft.id), "warnings": warnings,
              "published_at": book.published_at.isoformat()}
    db.add(PublishRun(idempotency_key=body.idempotency_key, book_id=book_id, result=result))
    _audit(db, admin, "book.publish", "book", book_id, f"发布书籍《{book.title}》")
    db.commit()
    return result


@router.post("/books/{book_id}/offline")
def admin_offline_book(book_id: str, db: Session = Depends(get_db),
                       admin: AdminUser = Depends(require_role("publisher", "super_admin"))):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    book.status = "offline"  # public list/detail/content stop exposing it; user snapshots kept
    book.version += 1
    _audit(db, admin, "book.offline", "book", book_id, f"下架书籍《{book.title}》")
    db.commit()
    return {"ok": True, "book_id": book_id, "status": "offline"}


# ---------- users / roles / audit ----------

@router.get("/users")
def admin_list_users(db: Session = Depends(get_db),
                     admin: AdminUser = Depends(require_role("editor", "publisher", "super_admin"))):
    users = db.execute(select(User).order_by(User.created_at)).scalars().all()
    items = []
    for u in users:
        notes_count = db.execute(select(Note).where(Note.user_id == u.id)).scalars().all()
        exp_row = db.get(UserExp, u.id)
        items.append({
            "id": str(u.id), "username": u.username, "nickname": u.nickname,
            "disabled": u.disabled, "notes_count": len(notes_count),
            "exp": exp_row.exp if exp_row else 0,
            "created_at": u.created_at.isoformat(),
            # never include private note bodies
        })
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.post("/users/{user_id}/disable")
def admin_disable_user(user_id: str, db: Session = Depends(get_db),
                       admin: AdminUser = Depends(require_role("super_admin"))):
    user = db.get(User, _uuid(user_id))
    if user is None:
        raise not_found("用户不存在")
    user.disabled = True
    user.version += 1
    # immediately revoke all sessions of the disabled user
    now = datetime.now(timezone.utc)
    tokens = db.execute(
        select(RefreshToken).where(RefreshToken.owner_type == "user",
                                   RefreshToken.owner_id == user.id,
                                   RefreshToken.revoked_at.is_(None))
    ).scalars().all()
    for t in tokens:
        t.revoked_at = now
    _audit(db, admin, "user.disable", "user", str(user.id), f"禁用用户 {user.username}")
    db.commit()
    return {"ok": True, "user_id": str(user.id), "disabled": True,
            "revoked_sessions": len(tokens)}


@router.patch("/admins/{admin_id}/role")
def admin_change_role(admin_id: str, body: RolePatchIn, db: Session = Depends(get_db),
                      admin: AdminUser = Depends(require_role("super_admin"))):
    target = db.get(AdminUser, _uuid(admin_id))
    if target is None:
        raise not_found("管理员不存在")
    old = target.role
    target.role = body.role
    _audit(db, admin, "admin.role_change", "admin", str(target.id),
           f"角色变更 {target.username}: {old} -> {body.role}")
    db.commit()
    return {"id": str(target.id), "username": target.username, "role": target.role}


@router.get("/audit-logs")
def admin_audit_logs(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                     db: Session = Depends(get_db),
                     admin: AdminUser = Depends(current_admin)):
    rows = db.execute(select(AuditLog).order_by(AuditLog.created_at.desc())).scalars().all()
    total = len(rows)
    items = [{
        "id": str(r.id), "actor_type": r.actor_type, "actor_id": r.actor_id,
        "action": r.action, "object_type": r.object_type, "object_id": r.object_id,
        "summary": r.summary, "created_at": r.created_at.isoformat(),
    } for r in rows[(page - 1) * page_size: page * page_size]]
    return {"items": items, "total": total, "page": page, "page_size": page_size}
