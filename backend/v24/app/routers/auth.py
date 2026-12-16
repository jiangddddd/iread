"""Auth endpoints: register/login/refresh/logout + independent admin login."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..deps import get_db, rate_limit
from ..errors import conflict, err, unauthorized
from ..models import AdminUser, RefreshToken, User
from ..schemas import LoginIn, LogoutIn, RefreshIn, RegisterIn
from ..security import (
    hash_password, hash_refresh, issue_access_token, new_refresh_token, refresh_expiry,
    validate_password_policy, validate_username, verify_password,
)

router = APIRouter()


def _user_payload(user: User) -> dict:
    return {
        "id": str(user.id),
        "username": user.username,
        "nickname": user.nickname,
        "avatar_url": user.avatar_url,
        "version": user.version,
    }


def _admin_payload(admin: AdminUser) -> dict:
    return {"id": str(admin.id), "username": admin.username, "role": admin.role}


def _issue_pair(db: Session, owner_type: str, owner_id, subject_payload: dict, role: str | None = None) -> dict:
    raw = new_refresh_token()
    rt = RefreshToken(
        owner_type=owner_type, owner_id=owner_id,
        token_hash=hash_refresh(raw), expires_at=refresh_expiry(),
    )
    db.add(rt)
    db.flush()
    return {
        "user": subject_payload,
        "access_token": issue_access_token(str(owner_id), owner_type, role),
        "refresh_token": raw,
        "token_type": "bearer",
        "expires_in": 900,
    }


def _rotate(db: Session, raw_token: str) -> RefreshToken:
    now = datetime.now(timezone.utc)
    rt = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh(raw_token))
    ).scalar_one_or_none()
    if rt is None or rt.revoked_at is not None or rt.expires_at <= now:
        raise unauthorized("refresh token 无效或已失效")
    return rt


@router.post("/auth/register", status_code=201,
             dependencies=[Depends(rate_limit("register", 20, 60))])
def register(body: RegisterIn, db: Session = Depends(get_db)):
    validate_username(body.username)
    validate_password_policy(body.password)
    exists = db.execute(select(User).where(User.username == body.username)).scalar_one_or_none()
    if exists:
        raise conflict("USERNAME_TAKEN", "用户名已被占用", {"username": body.username})
    user = User(username=body.username, password_hash=hash_password(body.password),
                nickname=body.nickname)
    db.add(user)
    db.flush()
    resp = _issue_pair(db, "user", user.id, _user_payload(user))
    db.commit()
    return resp


@router.post("/auth/login", dependencies=[Depends(rate_limit("login", 20, 60))])
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.execute(select(User).where(User.username == body.username)).scalar_one_or_none()
    # Unified 401: never reveal whether the account exists
    if user is None or user.disabled or not verify_password(body.password, user.password_hash):
        raise unauthorized("用户名或密码不正确")
    resp = _issue_pair(db, "user", user.id, _user_payload(user))
    db.commit()
    return resp


@router.post("/auth/refresh", dependencies=[Depends(rate_limit("refresh", 30, 60))])
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    rt = _rotate(db, body.refresh_token)
    now = datetime.now(timezone.utc)
    if rt.owner_type == "user":
        owner = db.get(User, rt.owner_id)
        if owner is None or owner.disabled:
            raise unauthorized("账号已被禁用")
        payload = _user_payload(owner)
        role = None
    else:
        owner = db.get(AdminUser, rt.owner_id)
        if owner is None:
            raise unauthorized("管理员不存在")
        payload = _admin_payload(owner)
        role = owner.role
    # rotate: revoke old, issue new
    raw = new_refresh_token()
    new_rt = RefreshToken(owner_type=rt.owner_type, owner_id=rt.owner_id,
                          token_hash=hash_refresh(raw), expires_at=refresh_expiry())
    db.add(new_rt)
    db.flush()
    rt.revoked_at = now
    rt.replaced_by = new_rt.id
    resp = {
        "user": payload,
        "access_token": issue_access_token(str(rt.owner_id), rt.owner_type, role),
        "refresh_token": raw,
        "token_type": "bearer",
        "expires_in": 900,
    }
    db.commit()
    return resp


@router.post("/auth/logout", dependencies=[Depends(rate_limit("logout", 30, 60))])
def logout(body: LogoutIn, db: Session = Depends(get_db)):
    rt = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh(body.refresh_token))
    ).scalar_one_or_none()
    # idempotent: unknown or already-revoked tokens still return success
    if rt is not None and rt.revoked_at is None:
        rt.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return {"ok": True}
