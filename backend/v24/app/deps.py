"""Shared dependencies: DB session, auth guards, admin roles, lightweight rate limiting."""
from __future__ import annotations

import time
from collections import defaultdict
from threading import Lock

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from .db import SessionLocal
from .errors import forbidden, unauthorized, ApiError
from .models import AdminUser, User
from .security import decode_access_token


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _bearer(request: Request) -> str:
    auth = request.headers.get("Authorization", "")
    if not auth.lower().startswith("bearer "):
        raise unauthorized()
    return auth[7:].strip()


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    payload = decode_access_token(_bearer(request))
    if payload.get("typ") != "user":
        raise unauthorized()
    user = db.get(User, payload["sub"])
    if user is None or user.disabled:
        raise unauthorized("账号已被禁用或不存在")
    return user


def current_admin(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    payload = decode_access_token(_bearer(request))
    if payload.get("typ") != "admin":
        raise forbidden("需要管理员凭证")
    admin = db.get(AdminUser, payload["sub"])
    if admin is None:
        raise forbidden("管理员不存在")
    return admin


def require_role(*roles: str):
    def dep(admin: AdminUser = Depends(current_admin)) -> AdminUser:
        if admin.role not in roles:
            raise forbidden(f"需要角色：{'/'.join(roles)}")
        return admin
    return dep


# ---- lightweight fixed-window rate limiter (per-process; swap for Redis in prod) ----

class RateLimiter:
    def __init__(self):
        self._hits: dict[str, list[float]] = defaultdict(list)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int) -> bool:
        now = time.time()
        cutoff = now - window_seconds
        with self._lock:
            hits = [h for h in self._hits[key] if h > cutoff]
            self._hits[key] = hits
            if len(hits) >= limit:
                return False
            hits.append(now)
            return True


limiter = RateLimiter()


def rate_limit(bucket: str, limit: int = 20, window_seconds: int = 60):
    def dep(request: Request):
        from .config import settings
        if not settings.RATE_LIMIT_ENABLED:
            return
        ip = request.client.host if request.client else "unknown"
        if not limiter.check(f"{bucket}:{ip}", limit, window_seconds):
            raise ApiError(429, "RATE_LIMITED", "请求过于频繁，请稍后再试",
                           {"retry_after_seconds": window_seconds})
    return dep
