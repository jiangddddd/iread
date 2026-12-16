"""创建应用数据库（无需 psql、无需 Docker）。

从环境变量或 backend/.env 读取 DATABASE_URL，用其中的连接参数连到
PostgreSQL 的维护库（默认 postgres，可用 MAINTENANCE_DB 覆盖），
仅在目标库不存在时执行 CREATE DATABASE。不会在输出中打印任何凭据。

用法（在 backend/ 目录下）：
    python scripts/create_db.py
"""
from __future__ import annotations

import os
import sys
from urllib.parse import parse_qsl, unquote, urlparse

import psycopg2
from psycopg2 import sql

sys.path.insert(0, __file__.rsplit("scripts", 1)[0])  # 保证能导入 app 包
from app.config import settings  # noqa: E402


def _parse_pg_dsn(dsn: str):
    """把 postgresql[+driver]://user:pass@host:port/dbname?query 解析为 psycopg2 参数。"""
    u = urlparse(dsn)
    if not u.scheme.startswith("postgres"):
        raise SystemExit("DATABASE_URL 必须以 postgresql:// 或 postgresql+psycopg2:// 开头")
    q = dict(parse_qsl(u.query))
    params = {
        "user": unquote(u.username) if u.username else None,
        "password": unquote(u.password) if u.password else None,
        "host": u.hostname or q.get("host") or "localhost",
        "port": u.port or int(q.get("port", "5432")),
    }
    params = {k: v for k, v in params.items() if v is not None}
    dbname = (u.path or "").lstrip("/").split("/")[0] or q.get("dbname")
    return params, dbname


def main() -> None:
    dsn = settings.DATABASE_URL
    if not dsn:
        raise SystemExit("未配置 DATABASE_URL：请先在 backend/.env 或环境变量中设置")
    params, dbname = _parse_pg_dsn(dsn)
    if not dbname:
        raise SystemExit("DATABASE_URL 中缺少数据库名，例如 …:5432/readapp")

    maintenance = os.environ.get("MAINTENANCE_DB", "postgres")
    try:
        conn = psycopg2.connect(dbname=maintenance, connect_timeout=10, **params)
    except psycopg2.OperationalError as e:
        raise SystemExit(
            "无法连接 PostgreSQL 维护库，请检查：\n"
            "  1. PostgreSQL 服务是否已启动（services.msc 中 postgresql-* 服务）\n"
            "  2. .env 中 DATABASE_URL 的主机、端口、用户名、密码是否正确\n"
            f"  原始错误：{type(e).__name__}") from e
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (dbname,))
            if cur.fetchone():
                print(f"数据库 {dbname} 已存在，跳过创建")
            else:
                cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(dbname)))
                print(f"已创建数据库 {dbname}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
