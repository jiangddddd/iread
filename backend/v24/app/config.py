"""Application configuration. Secrets come from environment; never hard-code real values."""
from __future__ import annotations

import os


def _load_dotenv() -> None:
    """Load KEY=VALUE lines from backend/.env if present (no extra dependency).

    Real environment variables always win; the file only fills in missing names.
    Comment lines (#) and blank lines are ignored. Values are used verbatim."""
    path = os.path.join(os.path.dirname(__file__), "..", ".env")
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            if key and key not in os.environ:
                os.environ[key] = value.strip()


_load_dotenv()


def _get(name: str, default: str | None = None) -> str | None:
    v = os.environ.get(name)
    return v if v not in (None, "") else default


_DEV_DATABASE_URL = "postgresql+psycopg2://postgres@/readapp?host=/tmp/pgdata"


class Settings:
    # Required in production; the pgserver socket URL is a development-only fallback
    # and is NEVER used when APP_ENV=production (fails fast instead of silently
    # pointing at a nonexistent sandbox instance).
    APP_ENV: str = _get("APP_ENV", "development")
    DATABASE_URL: str | None = (
        _get("DATABASE_URL") or (_DEV_DATABASE_URL if _get("APP_ENV", "development") != "production" else None)
    )
    JWT_SECRET: str = _get("JWT_SECRET", "dev-only-insecure-secret-change-me")
    FRONTEND_ORIGINS: str = _get("FRONTEND_ORIGINS", "")

    ACCESS_TOKEN_TTL_SECONDS: int = int(_get("ACCESS_TOKEN_TTL_SECONDS", "900"))  # 15 min
    REFRESH_TOKEN_TTL_SECONDS: int = int(_get("REFRESH_TOKEN_TTL_SECONDS", str(30 * 24 * 3600)))  # 30 days

    MEDIA_DIR: str = _get("MEDIA_DIR", os.path.join(os.path.dirname(__file__), "..", "media_private"))
    MEDIA_TICKET_TTL_SECONDS: int = int(_get("MEDIA_TICKET_TTL_SECONDS", "300"))  # <= 5 min

    RATE_LIMIT_ENABLED: bool = _get("RATE_LIMIT_ENABLED", "true").lower() == "true"

    @property
    def cors_origins(self) -> list[str]:
        origins = ["http://localhost:7100", "http://127.0.0.1:7100"]
        for o in (self.FRONTEND_ORIGINS or "").split(","):
            o = o.strip()
            if o:
                origins.append(o)
        return origins

    def validate_production(self) -> None:
        if self.APP_ENV == "production":
            if not self.DATABASE_URL:
                raise RuntimeError(
                    "DATABASE_URL is not set: configure the managed PostgreSQL DSN "
                    "via the platform secret store (never the sandbox pgserver instance)")
            if "/tmp/pgdata" in self.DATABASE_URL:
                raise RuntimeError("DATABASE_URL must point to the managed PostgreSQL in production")
            if self.JWT_SECRET == "dev-only-insecure-secret-change-me":
                raise RuntimeError("JWT_SECRET must be configured via platform secrets in production")


settings = Settings()
