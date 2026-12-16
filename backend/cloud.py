"""Owner-only HTTPS preview, with PostgreSQL kept on a private Unix socket."""

import os
import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Event, Thread


def preview_host():
    host = os.getenv("CODEX_PREVIEW_HOST", "")
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host):
        raise SystemExit("An exact HTTPS preview hostname is required.")
    return host


def snapshot(bindir: Path, socket: str, folder: Path):
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f")
    target = folder / f"wardrobe-{stamp}.dump"
    with NamedTemporaryFile(dir=folder, delete_on_close=False) as f:
        subprocess.run(
            [
                bindir / "pg_dump",
                "-h",
                socket,
                "-U",
                "owner",
                "-Fc",
                "--exclude-table-data=public.sessions",
                "postgres",
            ],
            stdout=f,
            check=True,
        )
        f.flush()
        os.fsync(f.fileno())
        subprocess.run(
            [bindir / "pg_restore", "--list", f.name], stdout=subprocess.DEVNULL, check=True
        )
        # Keep a private hard link after the temporary name is removed.
        os.link(f.name, target)
    for expired in sorted(folder.glob("wardrobe-????????T????????????.dump"))[:-7]:
        expired.unlink()
    return target


def periodic_backup(stop, *args):
    while not stop.wait(86400):
        try:
            snapshot(*args)
        except (OSError, subprocess.CalledProcessError):
            print("Wardrobe snapshot failed. Check disk capacity and database health.", flush=True)


def serve(bindir, socket, folder):
    import uvicorn

    preview_host()
    stop = Event()
    args = (bindir, socket, folder)
    snapshot(*args)
    worker = Thread(target=periodic_backup, args=(stop, *args), daemon=True)
    worker.start()
    try:
        uvicorn.run(
            "backend.api:app", host="0.0.0.0", port=3000, access_log=False, proxy_headers=False
        )
    finally:
        stop.set()
        worker.join()
        snapshot(*args)


if __name__ == "__main__":
    import argparse

    from backend.local import main

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--prepare",
        action="store_true",
        help="Initialize private storage without opening a listener",
    )
    opts = parser.parse_args()
    if not opts.prepare:
        preview_host()
    os.umask(0o077)
    main(cloud=True, prepare_only=opts.prepare)
