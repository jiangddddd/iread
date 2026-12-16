"""Password hashing (Argon2), JWT access tokens, refresh token issuance/rotation."""
from __future__ import annotations

import hashlib
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from .config import settings
from .errors import conflict, err, unauthorized

_pwd = PasswordHasher()  # argon2id, library defaults

USERNAME_RE = re.compile(r"^[A-Za-z0-9_\-\u4e00-\u9fff]{3,32}$")


def hash_password(password: str) -> str:
    return _pwd.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _pwd.verify(password_hash, password)
    except (VerifyMismatchError, Exception) as exc:
        if exc.__class__.__name__ == "VerifyMismatchError":
            return False
        raise


def validate_password_policy(password: str) -> None:
    ok = len(password) >= 8 and any(c.isalpha() for c in password) and any(c.isdigit() for c in password)
    if not ok:
        raise err(422, "VALIDATION_ERROR", "密码至少 8 位，且需同时包含字母和数字",
                  {"password": ["至少 8 位且包含字母和数字"]})


def validate_username(username: str) -> None:
    if not USERNAME_RE.match(username or ""):
        raise err(422, "VALIDATION_ERROR", "用户名需为 3—32 位字母、数字、下划线或中文",
                  {"username": ["3—32 位"]})


def issue_access_token(subject: str, token_type: str, role: str | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "typ": token_type,  # user|admin
        "iat": now,
        "exp": now + timedelta(seconds=settings.ACCESS_TOKEN_TTL_SECONDS),
        "jti": str(uuid.uuid4()),
    }
    if role:
        payload["role"] = role
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise unauthorized("凭证无效或已过期")


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_refresh(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def refresh_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(seconds=settings.REFRESH_TOKEN_TTL_SECONDS)
