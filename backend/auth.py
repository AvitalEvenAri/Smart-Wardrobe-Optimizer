"""Local development bootstrap. Only the database owner may issue sessions."""

import argparse
import hashlib
import os
import secrets
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import sqlalchemy as sa

from backend.database import engine_for, sessions, users


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue(conn, user_id: UUID | None = None) -> tuple[UUID, str]:
    if user_id is None:
        user_id = uuid4()
        conn.execute(users.insert().values(id=user_id, locale="he"))
    token = secrets.token_urlsafe(32)
    conn.execute(
        sessions.insert().values(
            digest=digest(token), user_id=user_id, expires_at=datetime.now(UTC) + timedelta(hours=8)
        )
    )
    return user_id, token


def provision(user_id: UUID | None, output: Path):
    """Create a private local credential without logging it or overwriting a file."""
    output.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    engine = engine_for("MIGRATION_DATABASE_URL")
    try:
        with engine.begin() as conn:
            _, token = issue(conn, user_id)
            fd = os.open(output, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w", encoding="ascii") as stream:
                stream.write(token)
    finally:
        engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Issue an eight-hour local test session")
    parser.add_argument(
        "--user-id", type=UUID, help="Existing user UUID. Omit to create a test account."
    )
    opts = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / ".local" / (secrets.token_hex(6) + ".token")
    try:
        provision(opts.user_id, output)
    except (sa.exc.SQLAlchemyError, OSError):
        raise SystemExit(
            "Cannot issue a local session. Check database and file permissions."
        ) from None
    print(f"Private token file: {output}")
