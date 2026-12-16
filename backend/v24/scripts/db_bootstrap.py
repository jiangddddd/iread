"""Start the local PostgreSQL instance (bundled binaries, no root needed) and create the app DB.
Production deployments instead point DATABASE_URL at a managed PostgreSQL service."""
from __future__ import annotations

import os
import sys

os.environ.setdefault("XDG_RUNTIME_DIR", "/tmp/pgruntime")
os.makedirs("/tmp/pgruntime", exist_ok=True)

import pgserver  # noqa: E402

PGDATA = "/tmp/pgdata"
DB_NAME = "readapp"


def main():
    pg = pgserver.get_server(PGDATA, cleanup_mode=None)  # server stays up after this script exits
    uri = pg.get_uri()
    print("postgres up:", uri)

    import psycopg2
    conn = psycopg2.connect(uri.replace("postgresql://", "postgres://"))
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("SELECT 1 FROM pg_database WHERE datname=%s", (DB_NAME,))
    if not cur.fetchone():
        cur.execute(f'CREATE DATABASE "{DB_NAME}"')
        print("created database", DB_NAME)
    conn.close()


if __name__ == "__main__":
    sys.exit(main())
