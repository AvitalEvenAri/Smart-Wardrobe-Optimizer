"""Run the private wardrobe on a managed HTTPS host with external PostgreSQL."""

import os

from sqlalchemy.engine import make_url

from backend.cloud import preview_host


def configure():
    host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "")
    if not host.endswith(".onrender.com"):
        raise SystemExit("Render external hostname required")
    os.environ["CODEX_PREVIEW_HOST"] = host
    preview_host()
    if len(os.getenv("FORMA_INVITE", "").strip()) < 32:
        raise SystemExit("Set a private registration code of at least 32 characters.")
    try:
        url = make_url(os.environ["DATABASE_URL"])
        if not (
            url.username == "wardrobe_app"
            and url.password
            and url.host
            and url.query.get("sslmode") == "verify-full"
        ):
            raise ValueError
    except Exception:
        raise SystemExit("A restricted database login with verified TLS is required.") from None
    if os.getenv("MIGRATION_DATABASE_URL"):
        raise SystemExit("Do not give the web service migration credentials.")


if __name__ == "__main__":
    configure()
    import uvicorn

    uvicorn.run(
        "backend.api:app",
        host="0.0.0.0",
        port=int(os.environ["PORT"]),
        access_log=False,
        proxy_headers=False,
        limit_concurrency=8,
    )
