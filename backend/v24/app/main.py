"""FastAPI application entrypoint."""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import settings
from .db import engine
from .errors import ApiError, envelope, register_error_handlers
from fastapi.responses import JSONResponse
from .routers import admin, auth, me, public, quiz, shares

settings.validate_production()

app = FastAPI(title="我爱阅读 API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)

register_error_handlers(app)

app.include_router(auth.router, prefix="/api/v1", tags=["auth"])
app.include_router(me.router, prefix="/api/v1", tags=["me"])
app.include_router(public.router, prefix="/api/v1", tags=["public"])
app.include_router(quiz.router, prefix="/api/v1", tags=["quiz"])
app.include_router(shares.router, prefix="/api/v1", tags=["shares"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["admin"])


@app.get("/api/health")
def health():
    """Health check with a real database round-trip."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "database": "postgresql"}
    except Exception:
        return JSONResponse(status_code=503,
                            content=envelope("DB_UNAVAILABLE", "数据库连接失败"))
