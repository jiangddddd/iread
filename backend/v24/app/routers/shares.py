"""Shares: unpredictable tokens, public landing data, revoke, distinct created/opened/started events."""
from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..deps import current_user, get_db, rate_limit
from ..errors import err, not_found
from ..models import Book, Insight, Lesson, Note, QuizAttempt, Share, ShareEvent, User
from ..schemas import ShareCreateIn

router = APIRouter()


def _snapshot_for(db: Session, share: Share) -> dict:
    """Public landing payload; no account tokens, OpenIDs or other private fields."""
    if share.resource_type == "book":
        b = db.get(Book, share.resource_id)
        if b is None or b.status != "published":
            return {"status": "offline", "resource_type": "book"}
        return {"status": "ok", "resource_type": "book",
                "data": {"id": b.id, "title": b.title, "author": b.author,
                         "description": b.description, "rating": b.rating}}
    if share.resource_type == "lesson":
        try:
            l = db.get(Lesson, uuid.UUID(share.resource_id))
        except (ValueError, TypeError):
            l = None
        if l is None or l.status != "published":
            return {"status": "offline", "resource_type": "lesson"}
        return {"status": "ok", "resource_type": "lesson",
                "data": {"id": str(l.id), "title": l.title, "book_id": l.book_id}}
    if share.resource_type == "note":
        # notes are shared as the public snapshot captured at creation time;
        # it survives edits/deletion of the original private note
        return {"status": "ok", "resource_type": "note", "data": share.snapshot or {}}
    if share.resource_type == "quiz_result":
        try:
            a = db.get(QuizAttempt, uuid.UUID(share.resource_id))
        except (ValueError, TypeError):
            a = None
        if a is None or not a.settled:
            return {"status": "offline", "resource_type": "quiz_result"}
        return {"status": "ok", "resource_type": "quiz_result",
                "data": {"id": str(a.id), "quiz_id": str(a.quiz_id),
                         "score": a.score, "passed": a.passed}}
    if share.resource_type == "insight":
        try:
            ins = db.get(Insight, uuid.UUID(share.resource_id))
        except (ValueError, TypeError):
            ins = None
        b = db.get(Book, ins.book_id) if ins else None
        if ins is None or ins.status != "published" or b is None or b.status != "published":
            return {"status": "offline", "resource_type": "insight"}
        return {"status": "ok", "resource_type": "insight",
                "data": {"id": str(ins.id), "book_id": ins.book_id,
                         "book_title": b.title, "order": ins.order,
                         "question": ins.question, "judgment": ins.judgment,
                         "content": ins.content, "case_text": ins.case_text,
                         "sources": ins.sources or []}}
    return {"status": "offline", "resource_type": share.resource_type}


def _log(db: Session, share_id: uuid.UUID, event: str) -> None:
    db.add(ShareEvent(share_id=share_id, event=event))


@router.post("/shares", status_code=201,
             dependencies=[Depends(rate_limit("share_create", 20, 60))])
def create_share(body: ShareCreateIn, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    snapshot = None
    if body.resource_type == "book":
        b = db.get(Book, body.resource_id)
        if b is None or b.status != "published":
            raise not_found("书籍不存在或未发布")
    elif body.resource_type == "lesson":
        try:
            l = db.get(Lesson, uuid.UUID(body.resource_id))
        except (ValueError, TypeError):
            l = None
        if l is None or l.status != "published":
            raise not_found("课时不存在或未发布")
    elif body.resource_type == "note":
        try:
            n = db.get(Note, uuid.UUID(body.resource_id))
        except (ValueError, TypeError):
            n = None
        if n is None or n.user_id != user.id:
            raise not_found("笔记不存在")
        b = db.get(Book, n.book_id)
        snapshot = {
            "note_id": str(n.id), "book_title": b.title if b else n.book_id,
            "type": n.type, "content": n.content, "quote": n.quote,
        }
    elif body.resource_type == "quiz_result":
        try:
            a = db.get(QuizAttempt, uuid.UUID(body.resource_id))
        except (ValueError, TypeError):
            a = None
        if a is None or a.user_id != user.id or not a.settled:
            raise not_found("答题结果不存在")
    elif body.resource_type == "insight":
        try:
            ins = db.get(Insight, uuid.UUID(body.resource_id))
        except (ValueError, TypeError):
            ins = None
        b = db.get(Book, ins.book_id) if ins else None
        if ins is None or ins.status != "published":
            raise not_found("观点不存在或未发布")
        if b is None or b.status != "published":
            raise not_found("书籍不存在或未发布")

    share = Share(token=secrets.token_urlsafe(32), user_id=user.id,
                  resource_type=body.resource_type, resource_id=body.resource_id,
                  snapshot=snapshot)
    db.add(share)
    db.flush()
    _log(db, share.id, "created")  # creating is NOT counted as sent/opened
    db.commit()
    return {
        "id": str(share.id),
        "token": share.token,
        "url": f"/api/v1/shares/{share.token}",
        "resource_type": share.resource_type,
        "resource_id": share.resource_id,
    }


def _share_status(share: Share) -> str | None:
    now = datetime.now(timezone.utc)
    if share.revoked_at is not None:
        return "revoked"
    if share.expires_at is not None and share.expires_at <= now:
        return "expired"
    return None


@router.get("/shares/{token}")
def open_share(token: str, db: Session = Depends(get_db)):
    share = db.execute(select(Share).where(Share.token == token)).scalar_one_or_none()
    if share is None:
        raise not_found("分享不存在")
    status = _share_status(share)
    if status:
        return {"status": status, "resource_type": share.resource_type}
    payload = _snapshot_for(db, share)
    if payload["status"] == "ok":
        _log(db, share.id, "opened")  # distinct from created/started
        db.commit()
    return {"share_id": str(share.id), **payload}


@router.post("/shares/{token}/events")
def share_event(token: str, body: dict, db: Session = Depends(get_db)):
    share = db.execute(select(Share).where(Share.token == token)).scalar_one_or_none()
    if share is None or _share_status(share):
        raise not_found("分享不可用")
    event = body.get("event")
    if event != "started":
        raise err(422, "VALIDATION_ERROR", "请求参数不正确", {"event": ["仅支持 started"]})
    _log(db, share.id, "started")
    db.commit()
    return {"ok": True}


@router.delete("/me/shares/{share_id}")
def revoke_share(share_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        sid = uuid.UUID(share_id)
    except (ValueError, TypeError):
        raise not_found("分享不存在")
    share = db.get(Share, sid)
    if share is None or share.user_id != user.id:
        raise not_found("分享不存在")
    if share.revoked_at is None:
        share.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return {"ok": True}
