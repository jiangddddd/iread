"""Unified error envelope: {code, message, details, request_id}."""
from __future__ import annotations

import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: dict | None = None):
        self.status = status
        self.code = code
        self.message = message
        self.details = details or {}


def err(status: int, code: str, message: str, details: dict | None = None) -> ApiError:
    return ApiError(status, code, message, details)


def envelope(code: str, message: str, details: dict | None = None, request_id: str | None = None) -> dict:
    return {
        "code": code,
        "message": message,
        "details": details or {},
        "request_id": request_id or str(uuid.uuid4()),
    }


def not_found(message: str = "资源不存在", details: dict | None = None) -> ApiError:
    return ApiError(404, "NOT_FOUND", message, details)


def unauthorized(message: str = "未登录或凭证已失效") -> ApiError:
    return ApiError(401, "UNAUTHORIZED", message)


def forbidden(message: str = "权限不足") -> ApiError:
    return ApiError(403, "FORBIDDEN", message)


def conflict(code: str, message: str, details: dict | None = None) -> ApiError:
    return ApiError(409, code, message, details)


def bad_request(code: str, message: str, details: dict | None = None) -> ApiError:
    return ApiError(400, code, message, details)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error_handler(request: Request, exc: ApiError):
        return JSONResponse(status_code=exc.status, content=envelope(exc.code, exc.message, exc.details))

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(request: Request, exc: RequestValidationError):
        details = {}
        for e in exc.errors():
            loc = ".".join(str(p) for p in e.get("loc", []) if p != "body")
            details.setdefault(loc or "body", []).append(e.get("msg", "invalid"))
        return JSONResponse(
            status_code=422,
            content=envelope("VALIDATION_ERROR", "请求参数不正确", details),
        )
