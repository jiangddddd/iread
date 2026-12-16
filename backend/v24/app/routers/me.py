"""User-space endpoints: /me, shelf, notes, cross-device progress."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import hashlib
import json

from ..deps import current_user, get_db
from ..errors import bad_request, conflict, err, not_found
from ..models import (
    Book, Chapter, ChapterRevision, HomeActivity, Insight, InsightsProgress,
    ListeningEvent, ListeningProgress, Note, ReadingProgress,
    ReadingProgressEvent, Shelf, Share, SyncOperation, User,
)
from ..schemas import (
    InsightsProgressIn, ListeningEventIn, MePatchIn, NoteCreateIn, NoteDeleteIn, NotePatchIn,
    ReadingProgressIn, ShelfPutIn,
)

router = APIRouter()


# ================= V2.4 同步原语 =================

def _payload_hash(payload: dict) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str).encode()
    ).hexdigest()


def _op_replay(db: Session, user: User, operation_id: str | None, scope: str, payload: dict):
    """operation_id 去重：同 ID 同载荷返回原结果；同 ID 不同载荷拒绝写入。"""
    if not operation_id:
        return None
    op = db.execute(
        select(SyncOperation).where(SyncOperation.user_id == user.id,
                                    SyncOperation.operation_id == operation_id)
    ).scalar_one_or_none()
    if op is None:
        return None
    if op.payload_hash == _payload_hash(payload):
        return op.result  # 重试返回原结果，不增加版本、不误报冲突
    raise conflict("OPERATION_ID_MISMATCH",
                   "同一 operation_id 携带了不同载荷，已拒绝写入",
                   {"operation_id": operation_id, "scope": op.scope})


def _op_record(db: Session, user: User, operation_id: str | None, scope: str,
               payload: dict, result: dict, result_version: int) -> None:
    if not operation_id:
        return
    db.add(SyncOperation(user_id=user.id, operation_id=operation_id, scope=scope,
                         payload_hash=_payload_hash(payload), result=result,
                         result_version=result_version))


def _touch_home(db: Session, user: User, mode: str, target: dict, summary: str,
                expected_activity_version: int | None) -> tuple[int, bool]:
    """首页最近活动只认主动行为；活动版本过期时仅更新模式进度、不回切首页。"""
    home = db.get(HomeActivity, user.id)
    if home is None:
        home = HomeActivity(user_id=user.id, mode=mode, target={}, version=0)
        db.add(home)
        db.flush()
    if expected_activity_version is not None and expected_activity_version != home.version:
        return home.version, False  # 迟到的请求不得把首页切回旧模式
    home.mode = mode
    home.target = target
    home.summary = summary
    home.version += 1
    return home.version, True


def _chapter_label(db: Session, chapter_version_id) -> str | None:
    if not chapter_version_id:
        return None
    rev = db.get(ChapterRevision, chapter_version_id)
    if rev is None:
        return None
    ch = db.get(Chapter, rev.chapter_id)
    return ch.title if ch else None


def _block_sort_key(db: Session, chapter_version_id, block_id, offset) -> list | None:
    """同修订内按章序、块序、偏移比较最远位置。"""
    rev = db.get(ChapterRevision, chapter_version_id)
    if rev is None:
        return None
    ch = db.get(Chapter, rev.chapter_id)
    if ch is None:
        return None
    idx = None
    for i, b in enumerate(rev.blocks or []):
        if b.get("id") == block_id:
            idx = i
            break
    if idx is None:
        return None
    return [ch.order, idx, int(offset or 0)]


def _note_dict(n: Note) -> dict:
    return {
        "id": str(n.id),
        "client_note_id": n.client_note_id,
        "book_id": n.book_id,
        "type": n.type,
        "content": n.content,
        "quote": n.quote,
        "chapter_id": str(n.chapter_id) if n.chapter_id else None,
        "chapter_version_id": str(n.chapter_version_id) if n.chapter_version_id else None,
        "block_id": n.block_id,
        "anchor_start": n.anchor_start,
        "anchor_end": n.anchor_end,
        "lesson_id": str(n.lesson_id) if n.lesson_id else None,
        "version": n.version,
        "created_at": n.created_at.isoformat(),
        "updated_at": n.updated_at.isoformat(),
    }


@router.get("/me")
def get_me(user: User = Depends(current_user)):
    return {
        "id": str(user.id), "username": user.username, "nickname": user.nickname,
        "avatar_url": user.avatar_url, "version": user.version,
    }


@router.patch("/me")
def patch_me(body: MePatchIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if body.expected_version is not None and body.expected_version != user.version:
        raise conflict("VERSION_CONFLICT", "版本冲突，请刷新后重试",
                       {"current_version": user.version})
    if body.nickname is not None:
        user.nickname = body.nickname
    if body.avatar_url is not None:
        user.avatar_url = body.avatar_url
    user.version += 1
    db.commit()
    return {
        "id": str(user.id), "username": user.username, "nickname": user.nickname,
        "avatar_url": user.avatar_url, "version": user.version,
    }


# ---- shelf ----

@router.get("/me/shelf")
def get_shelf(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.execute(
        select(Shelf, Book).join(Book, Shelf.book_id == Book.id)
        .where(Shelf.user_id == user.id).order_by(Shelf.created_at)
    ).all()
    items = [{
        "book_id": s.book_id, "status": s.status, "title": b.title, "author": b.author,
        "added_at": s.created_at.isoformat(),
    } for s, b in rows]
    return {"items": items, "total": len(items), "page": 1, "page_size": len(items)}


@router.put("/me/shelf/{book_id}")
def put_shelf(book_id: str, body: ShelfPutIn,
              db: Session = Depends(get_db), user: User = Depends(current_user)):
    book = db.get(Book, book_id)
    if book is None:
        raise not_found("书籍不存在")
    existing = db.execute(
        select(Shelf).where(Shelf.user_id == user.id, Shelf.book_id == book_id)
    ).scalar_one_or_none()
    if existing:
        existing.status = body.status  # idempotent re-add: single row, update status
        db.commit()
        return {"book_id": book_id, "status": existing.status, "already_on_shelf": True}
    db.add(Shelf(user_id=user.id, book_id=book_id, status=body.status))
    db.commit()
    return {"book_id": book_id, "status": body.status, "already_on_shelf": False}


@router.delete("/me/shelf/{book_id}")
def delete_shelf(book_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.execute(
        select(Shelf).where(Shelf.user_id == user.id, Shelf.book_id == book_id)
    ).scalar_one_or_none()
    if row:
        db.delete(row)
        db.commit()
    # notes & progress are intentionally preserved
    return {"ok": True}


# ---- notes ----

@router.get("/me/notes")
def list_notes(book_id: str | None = None, page: int = Query(1, ge=1),
               page_size: int = Query(20, ge=1, le=100),
               db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Note).where(Note.user_id == user.id)
    if book_id:
        q = q.where(Note.book_id == book_id)
    q = q.order_by(Note.created_at.desc())
    rows = db.execute(q).scalars().all()
    total = len(rows)
    items = [_note_dict(n) for n in rows[(page - 1) * page_size: page * page_size]]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def _find_note_by_client_id(db: Session, user: User, client_note_id: str | None) -> Note | None:
    if not client_note_id:
        return None
    return db.execute(
        select(Note).where(Note.user_id == user.id,
                           Note.client_note_id == client_note_id)
    ).scalar_one_or_none()


@router.post("/me/notes", status_code=201)
def create_note(body: NoteCreateIn, response: Response,
                db: Session = Depends(get_db), user: User = Depends(current_user)):
    if db.get(Book, body.book_id) is None:
        raise not_found("书籍不存在")
    # V2.4：创建按 client_note_id 去重，重试返回已建笔记（HTTP 200）
    existing = _find_note_by_client_id(db, user, body.client_note_id)
    if existing is not None:
        response.status_code = 200
        return _note_dict(existing)
    n = Note(
        user_id=user.id, client_note_id=body.client_note_id,
        book_id=body.book_id, type=body.type, content=body.content,
        quote=body.quote, block_id=body.block_id, anchor_start=body.anchor_start,
        anchor_end=body.anchor_end,
        chapter_id=_uuid_or_400(body.chapter_id, "chapter_id"),
        chapter_version_id=_uuid_or_400(body.chapter_version_id, "chapter_version_id"),
        lesson_id=_uuid_or_400(body.lesson_id, "lesson_id"),
    )
    db.add(n)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # 并发同 client_note_id：按去重重放处理
        existing = _find_note_by_client_id(db, user, body.client_note_id)
        if existing is not None:
            response.status_code = 200
            return _note_dict(existing)
        raise
    db.refresh(n)
    return _note_dict(n)


def _uuid_or_400(v, field):
    if v is None:
        return None
    try:
        return uuid.UUID(v)
    except (ValueError, TypeError):
        raise err(422, "VALIDATION_ERROR", "请求参数不正确", {field: ["必须为合法 UUID"]})


def _own_note(db: Session, user: User, note_id: str) -> Note:
    try:
        uid = uuid.UUID(note_id)
    except (ValueError, TypeError):
        raise not_found("笔记不存在")
    n = db.get(Note, uid)
    # Private object accessed cross-account -> uniform 404
    if n is None or n.user_id != user.id:
        raise not_found("笔记不存在")
    return n


@router.get("/me/notes/{note_id}")
def get_note(note_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _note_dict(_own_note(db, user, note_id))


@router.patch("/me/notes/{note_id}")
def patch_note(note_id: str, body: NotePatchIn,
               db: Session = Depends(get_db), user: User = Depends(current_user)):
    n = _own_note(db, user, note_id)
    if body.expected_version != n.version:
        raise conflict("VERSION_CONFLICT", "版本冲突，请刷新后重试",
                       {"current_version": n.version})
    n.content = body.content
    n.version += 1
    db.commit()
    return _note_dict(n)


@router.delete("/me/notes/{note_id}")
def delete_note(note_id: str, body: NoteDeleteIn | None = None,
                db: Session = Depends(get_db), user: User = Depends(current_user)):
    n = _own_note(db, user, note_id)
    if body and body.expected_version is not None and body.expected_version != n.version:
        raise conflict("VERSION_CONFLICT", "笔记已在另一设备修改，未删除",
                       {"current_version": n.version})
    # revoking associated shares
    shares = db.execute(
        select(Share).where(Share.resource_type == "note",
                            Share.resource_id == str(n.id),
                            Share.revoked_at.is_(None))
    ).scalars().all()
    now = datetime.now(timezone.utc)
    for s in shares:
        s.revoked_at = now
    db.delete(n)
    db.commit()
    return {"ok": True, "revoked_shares": len(shares)}


# ---- progress ----

@router.get("/me/progress")
def get_progress(db: Session = Depends(get_db), user: User = Depends(current_user)):
    reading_rows = db.execute(
        select(ReadingProgress).where(ReadingProgress.user_id == user.id)
    ).scalars().all()
    listening_rows = db.execute(
        select(ListeningProgress).where(ListeningProgress.user_id == user.id)
    ).scalars().all()
    insights_rows = db.execute(
        select(InsightsProgress).where(InsightsProgress.user_id == user.id)
    ).scalars().all()
    return {
        "reading": [{
            "book_id": r.book_id,
            "revision_id": str(r.revision_id) if r.revision_id else None,
            "chapter_version_id": str(r.chapter_version_id) if r.chapter_version_id else None,
            "anchor": r.anchor,
            "max_anchor": r.max_anchor,
            "max_position": r.max_position,
            "marked_complete": r.marked_complete,
            "version": r.version,
        } for r in reading_rows],
        "insights": [{
            "book_id": p.book_id,
            "insight_id": str(p.insight_id) if p.insight_id else None,
            "version": p.version,
        } for p in insights_rows],
        "listening": [{
            "lesson_id": str(l.lesson_id),
            "lesson_version_id": str(l.lesson_version_id),
            "listened_seconds": round(l.listened_seconds, 2),
            "last_position": l.last_position,
            "marked_listened": l.marked_listened,
        } for l in listening_rows],
        "quiz": _quiz_progress(db, user),
    }


def _quiz_progress(db: Session, user: User) -> dict:
    from ..models import QuizAttempt, UserQuizPass, UserExp
    attempts = db.execute(select(QuizAttempt).where(QuizAttempt.user_id == user.id)).scalars().all()
    passes = db.execute(select(UserQuizPass).where(UserQuizPass.user_id == user.id)).scalars().all()
    exp_row = db.get(UserExp, user.id)
    return {
        "attempts": len(attempts),
        "passed_quiz_ids": [str(p.quiz_id) for p in passes],
        "exp": exp_row.exp if exp_row else 0,
    }


def _merge_intervals(intervals: list[list[float]]) -> list[list[float]]:
    """Merge overlapping audio-time intervals; overlaps counted once."""
    spans = sorted(([float(a), float(b)] for a, b in intervals if b > a), key=lambda x: x[0])
    merged: list[list[float]] = []
    for a, b in spans:
        if merged and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return merged


def _union_seconds(merged: list[list[float]]) -> float:
    return sum(b - a for a, b in merged)


# ---- reading progress (V2.4) ----

def _resolve_anchor(body: ReadingProgressIn) -> tuple[uuid.UUID | None, dict | None]:
    """V2.4 锚点优先取 anchor.chapter_version_id，兼容一期顶层 chapter_version_id。"""
    anchor = body.anchor.model_dump() if body.anchor else None
    cv_raw = (anchor or {}).get("chapter_version_id") or body.chapter_version_id
    cv_id = None
    if cv_raw:
        try:
            cv_id = uuid.UUID(str(cv_raw))
        except (ValueError, TypeError):
            raise err(422, "VALIDATION_ERROR", "请求参数不正确",
                      {"chapter_version_id": ["必须为合法 UUID"]})
    if anchor is not None:
        anchor = {k: v for k, v in anchor.items() if v is not None}
        if cv_id is not None:
            anchor["chapter_version_id"] = str(cv_id)
    return cv_id, anchor


@router.put("/me/progress/reading")
def put_reading_progress(body: ReadingProgressIn, db: Session = Depends(get_db),
                         user: User = Depends(current_user)):
    payload = body.model_dump()
    # 1. operation_id 去重：同 ID 同载荷返回原结果，同 ID 不同载荷拒绝写入
    replay = _op_replay(db, user, body.operation_id, "reading", payload)
    if replay is not None:
        return replay

    # 2. lookup 临时查阅禁止写入原文进度与首页活动
    if body.mode == "lookup":
        raise bad_request("LOOKUP_WRITE_FORBIDDEN",
                          "临时查阅（lookup）不写入原文进度或首页最近活动",
                          {"mode": body.mode})

    cv_id, anchor = _resolve_anchor(body)

    book = db.get(Book, body.book_id)
    if book is None:
        raise not_found("书籍不存在")

    # 3. 修订校验：修订已变更 -> REVISION_CHANGED
    rev_id = None
    if body.revision_id:
        try:
            rev_id = uuid.UUID(body.revision_id)
        except (ValueError, TypeError):
            raise err(422, "VALIDATION_ERROR", "请求参数不正确",
                      {"revision_id": ["必须为合法 UUID"]})
        if book.published_revision_id and rev_id != book.published_revision_id:
            raise conflict("REVISION_CHANGED", "图书修订已变更，请重新拉取后定位",
                           {"revision_id": str(book.published_revision_id)})
    elif book.published_revision_id:
        rev_id = book.published_revision_id

    prog = db.execute(
        select(ReadingProgress).where(ReadingProgress.user_id == user.id,
                                      ReadingProgress.book_id == body.book_id)
        .with_for_update()
    ).scalar_one_or_none()

    # 4. 设备序号去重：同设备同序号已入账 -> 幂等成功（先于版本检查）
    dup = db.execute(
        select(ReadingProgressEvent).where(
            ReadingProgressEvent.user_id == user.id,
            ReadingProgressEvent.book_id == body.book_id,
            ReadingProgressEvent.device_id == body.device_id,
            ReadingProgressEvent.sequence == body.sequence)
    ).scalar_one_or_none()
    if dup and prog is not None:
        result = _progress_dict(prog, duplicate=True)
        _op_record(db, user, body.operation_id, "reading", payload, result, prog.version)
        db.commit()
        return result

    # 5. 旧序号不得回写云端位置
    last_seq = db.execute(
        select(ReadingProgressEvent.sequence)
        .where(ReadingProgressEvent.user_id == user.id,
               ReadingProgressEvent.book_id == body.book_id,
               ReadingProgressEvent.device_id == body.device_id)
        .order_by(ReadingProgressEvent.sequence.desc())
    ).first()
    if last_seq and body.sequence < last_seq[0]:
        details = _progress_dict(prog) if prog else {"max_position": 0, "version": 0}
        details["reason"] = "stale_sequence"
        raise conflict("STALE_SEQUENCE", "旧 sequence 不能覆盖云端进度", details)

    # 6. 条件写入：首次 expected_version=0 插入，后续按当前版本更新
    if prog is None:
        if body.expected_version != 0:
            raise conflict("PROGRESS_CONFLICT", "云端尚无进度，首次提交期望版本应为 0",
                           {"version": 0, "reason": "version_conflict"})
        prog = ReadingProgress(user_id=user.id, book_id=body.book_id, version=0)
        db.add(prog)
        db.flush()
    elif body.expected_version != prog.version:
        details = _progress_dict(prog)
        details.update({
            "label": _chapter_label(db, prog.chapter_version_id),
            "reason": "version_conflict",
        })
        raise conflict("PROGRESS_CONFLICT", "另一台设备更新了阅读位置", details)

    old_revision = prog.revision_id
    if cv_id is not None:
        prog.chapter_version_id = cv_id
    if anchor is not None:
        prog.anchor = anchor
    prog.revision_id = rev_id
    prog.max_position = max(prog.max_position, body.max_position)
    prog.marked_complete = prog.marked_complete or body.marked_complete
    prog.last_sequence = body.sequence
    prog.version += 1

    # 7. max_anchor：仅在同修订内按（章序、块序、偏移）比较；当前位置允许回退
    if anchor is not None and cv_id is not None:
        new_key = _block_sort_key(db, cv_id, anchor.get("block_id"), anchor.get("offset"))
        old_key = None
        old_anchor = prog.max_anchor
        if old_anchor and old_revision == rev_id and old_anchor.get("chapter_version_id"):
            try:
                old_cv = uuid.UUID(str(old_anchor["chapter_version_id"]))
            except (ValueError, TypeError):
                old_cv = None
            if old_cv is not None:
                old_key = _block_sort_key(db, old_cv, old_anchor.get("block_id"),
                                          old_anchor.get("offset"))
        if new_key is not None and (old_key is None or new_key > old_key):
            prog.max_anchor = anchor
        elif prog.max_anchor is None:
            prog.max_anchor = anchor

    db.add(ReadingProgressEvent(user_id=user.id, book_id=body.book_id,
                                device_id=body.device_id, sequence=body.sequence))

    # 8. 首页最近活动：仅主动行为（primary / continue_here）更新；活动版本过期不回切
    activity_version = None
    if body.mode == "primary" or body.intent == "continue_here":
        eff_cv = cv_id or prog.chapter_version_id
        label = _chapter_label(db, eff_cv)
        target = {
            "book_id": body.book_id,
            "chapter_version_id": str(eff_cv) if eff_cv else None,
            "block_id": (anchor or {}).get("block_id"),
        }
        activity_version, _ = _touch_home(db, user, "reading", target,
                                          label or book.title,
                                          body.expected_activity_version)

    result = _progress_dict(prog)
    result["activity_version"] = activity_version
    _op_record(db, user, body.operation_id, "reading", payload, result, prog.version)
    db.commit()
    return result


def _progress_dict(prog: ReadingProgress, duplicate: bool = False) -> dict:
    return {
        "book_id": prog.book_id,
        "revision_id": str(prog.revision_id) if prog.revision_id else None,
        "chapter_version_id": str(prog.chapter_version_id) if prog.chapter_version_id else None,
        "anchor": prog.anchor,
        "max_anchor": prog.max_anchor,
        "max_position": prog.max_position,
        "marked_complete": prog.marked_complete,
        "version": prog.version,
        "duplicate": duplicate,
    }


# ---- insights progress (V2.4) ----

@router.put("/me/progress/insights")
def put_insights_progress(body: InsightsProgressIn, db: Session = Depends(get_db),
                          user: User = Depends(current_user)):
    payload = body.model_dump()
    replay = _op_replay(db, user, body.operation_id, "insights", payload)
    if replay is not None:
        return replay
    if body.mode == "lookup":
        raise bad_request("LOOKUP_WRITE_FORBIDDEN",
                          "临时查阅（lookup）不写入精读进度或首页最近活动",
                          {"mode": body.mode})

    book = db.get(Book, body.book_id)
    if book is None or book.status != "published":
        raise not_found("书籍不存在或未发布")
    try:
        insight_id = uuid.UUID(body.insight_id)
    except (ValueError, TypeError):
        raise err(422, "VALIDATION_ERROR", "请求参数不正确", {"insight_id": ["必须为合法 UUID"]})
    insight = db.get(Insight, insight_id)
    if insight is None or insight.book_id != body.book_id or insight.status != "published":
        raise not_found("观点不存在")

    prog = db.execute(
        select(InsightsProgress).where(InsightsProgress.user_id == user.id,
                                       InsightsProgress.book_id == body.book_id)
        .with_for_update()
    ).scalar_one_or_none()
    if prog is None:
        if body.expected_version != 0:
            raise conflict("PROGRESS_CONFLICT", "云端尚无精读进度，首次提交期望版本应为 0",
                           {"version": 0, "reason": "version_conflict"})
        prog = InsightsProgress(user_id=user.id, book_id=body.book_id, version=0)
        db.add(prog)
        db.flush()
    elif body.expected_version != prog.version:
        cur = db.get(Insight, prog.insight_id) if prog.insight_id else None
        raise conflict("PROGRESS_CONFLICT", "另一台设备更新了精读位置", {
            "version": prog.version,
            "insight_id": str(prog.insight_id) if prog.insight_id else None,
            "label": f"观点 {cur.order} · {cur.question}" if cur else None,
            "reason": "version_conflict",
        })

    prog.insight_id = insight_id
    prog.last_sequence = max(prog.last_sequence, body.sequence)
    prog.version += 1

    activity_version = None
    if body.mode == "primary" or body.intent == "continue_here":
        activity_version, _ = _touch_home(
            db, user, "insights",
            {"book_id": body.book_id, "insight_id": str(insight_id)},
            f"观点 {insight.order} · {insight.question}",
            body.expected_activity_version)

    result = {
        "book_id": body.book_id,
        "insight_id": str(insight_id),
        "version": prog.version,
        "activity_version": activity_version,
        "duplicate": False,
    }
    _op_record(db, user, body.operation_id, "insights", payload, result, prog.version)
    db.commit()
    return result


@router.get("/me/reading-home")
def get_reading_home(db: Session = Depends(get_db), user: User = Depends(current_user)):
    """首页恢复：最近主动模式、目标、摘要、其他进度与活动版本。不可访问项被过滤。"""
    home = db.get(HomeActivity, user.id)
    pub = {b.id for b in db.execute(
        select(Book).where(Book.status == "published")).scalars().all()}
    reading = db.execute(
        select(ReadingProgress).where(ReadingProgress.user_id == user.id)).scalars().all()
    insights = db.execute(
        select(InsightsProgress).where(InsightsProgress.user_id == user.id)).scalars().all()
    other = {
        "reading": [{
            "book_id": r.book_id,
            "chapter_version_id": str(r.chapter_version_id) if r.chapter_version_id else None,
            "anchor": r.anchor, "max_anchor": r.max_anchor,
            "max_position": r.max_position, "marked_complete": r.marked_complete,
            "version": r.version,
        } for r in reading if r.book_id in pub],
        "insights": [{
            "book_id": p.book_id,
            "insight_id": str(p.insight_id) if p.insight_id else None,
            "version": p.version,
        } for p in insights if p.book_id in pub],
    }
    if home is None or (home.target.get("book_id") and home.target["book_id"] not in pub):
        return {"mode": None, "target": None, "summary": "",
                "activity_version": 0, "other_progress": other}
    return {"mode": home.mode, "target": home.target, "summary": home.summary,
            "activity_version": home.version, "other_progress": other}


@router.post("/me/progress/listening-events")
def post_listening_event(body: ListeningEventIn, db: Session = Depends(get_db),
                         user: User = Depends(current_user)):
    try:
        lesson_id = uuid.UUID(body.lesson_id)
        version_id = uuid.UUID(body.lesson_version_id)
    except (ValueError, TypeError):
        raise err(422, "VALIDATION_ERROR", "请求参数不正确", {"lesson_id": ["必须为合法 UUID"]})

    # idempotency: same event_id returns the same result and never double-counts
    existing = db.execute(
        select(ListeningEvent).where(ListeningEvent.event_id == body.event_id)
    ).scalar_one_or_none()
    prog = db.execute(
        select(ListeningProgress).where(
            ListeningProgress.user_id == user.id,
            ListeningProgress.lesson_version_id == version_id)
        .with_for_update()
    ).scalar_one_or_none()
    duration = _lesson_duration(db, version_id)
    if existing:
        return _listening_result(existing, prog, duration, duplicate=True)

    new_event = ListeningEvent(
        event_id=body.event_id, user_id=user.id, lesson_id=lesson_id,
        lesson_version_id=version_id, intervals=body.intervals,
        last_position=body.last_position, device_id=body.device_id,
        sequence=body.sequence,
    )
    db.add(new_event)
    if prog is None:
        prog = ListeningProgress(user_id=user.id, lesson_id=lesson_id,
                                 lesson_version_id=version_id, intervals=[])
        db.add(prog)
        db.flush()
    prog.intervals = _merge_intervals(list(prog.intervals or []) + list(body.intervals or []))
    prog.listened_seconds = _union_seconds(prog.intervals)
    prog.last_position = max(prog.last_position, body.last_position)
    prog.marked_listened = duration > 0 and prog.listened_seconds >= 0.9 * duration
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # concurrent duplicate event_id: settle as idempotent replay
        existing = db.execute(
            select(ListeningEvent).where(ListeningEvent.event_id == body.event_id)
        ).scalar_one_or_none()
        prog = db.execute(
            select(ListeningProgress).where(
                ListeningProgress.user_id == user.id,
                ListeningProgress.lesson_version_id == version_id)
        ).scalar_one_or_none()
        return _listening_result(existing, prog, duration, duplicate=True)
    return _listening_result(new_event, prog, duration)


def _lesson_duration(db: Session, lesson_version_id: uuid.UUID) -> float:
    from ..models import LessonVersion
    lv = db.get(LessonVersion, lesson_version_id)
    return lv.duration_seconds if lv else 0.0


def _listening_result(event, prog: ListeningProgress, duration: float, duplicate: bool = False) -> dict:
    listened = prog.listened_seconds if prog else 0.0
    return {
        "event_id": event.event_id if event else None,
        "listened_seconds": round(listened, 2),
        "duration_seconds": duration,
        "marked_listened": prog.marked_listened if prog else False,
        "duplicate": duplicate,
    }
