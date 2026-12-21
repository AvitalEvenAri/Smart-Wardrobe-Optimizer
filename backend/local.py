"""Run a persistent, loopback-only wardrobe with a private Unix socket."""

import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from alembic import command
from alembic.config import Config

from backend.database import engine_for

ROOT = Path(__file__).resolve().parents[1]


def main(*, cloud=False, prepare_only=False):
    bindir = Path(os.getenv("PG_BIN") or Path(shutil.which("initdb") or "/missing/initdb").parent)
    if cloud and not (bindir / "initdb").is_file():
        from importlib.util import find_spec

        package = find_spec("pgserver")
        if package and package.origin:
            bindir = Path(package.origin).parent / "pginstall" / "bin"
    if not (bindir / "initdb").is_file():
        raise SystemExit("Set PG_BIN to the PostgreSQL bin directory.")
    if not (ROOT / "prototype/dist/live/index.html").is_file():
        raise SystemExit("Build the client first: cd prototype && npm ci && npm run build")
    data = ROOT / ".local" / ("cloud-pgdata" if cloud else "pgdata")
    data.parent.mkdir(exist_ok=True, mode=0o700)

    def pg(tool, *args):
        subprocess.run([bindir / tool, "-D", data, *args], check=True, stdout=subprocess.DEVNULL)

    if not (data / "PG_VERSION").exists():
        pg(
            "initdb",
            "-U",
            "owner",
            "--auth-local=trust",
            "--auth-host=reject",
            "-E",
            "UTF8",
            "--locale=C",
        )
    with TemporaryDirectory(prefix="forma-", dir="/tmp") as sock:
        pg("pg_ctl", "-l", data / "local.log", "-o", f"-k {sock} -h ''", "-w", "start")
        try:
            os.environ["MIGRATION_DATABASE_URL"] = f"postgresql://owner@/postgres?host={sock}"
            os.environ["DATABASE_URL"] = f"postgresql://wardrobe_app@/postgres?host={sock}"
            command.upgrade(Config(ROOT / "alembic.ini"), "head")
            owner = engine_for("MIGRATION_DATABASE_URL")
            with owner.begin() as conn:
                if not conn.exec_driver_sql(
                    "SELECT 1 FROM pg_roles WHERE rolname='wardrobe_app'"
                ).scalar():
                    conn.exec_driver_sql("CREATE ROLE wardrobe_app LOGIN")
                conn.exec_driver_sql((ROOT / "backend/grants.sql").read_text())
            owner.dispose()
            del os.environ["MIGRATION_DATABASE_URL"]
            if cloud:
                from backend.cloud import serve, snapshot

                if prepare_only:
                    snapshot(bindir, sock, data.parent / "cloud-backups")
                    return

                return serve(bindir, sock, data.parent / "cloud-backups")
            uvicorn.run(
                "backend.api:app",
                host="127.0.0.1",
                port=8300,
                access_log=False,
                proxy_headers=False,
            )
        finally:
            pg("pg_ctl", "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    main()
