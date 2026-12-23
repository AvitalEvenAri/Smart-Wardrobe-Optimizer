import pytest

from backend.cloud import preview_host
from backend.hosted import configure


@pytest.mark.parametrize("value", ["", "*.invalid", "https://app.test", "x.test/", "x.test:3000"])
def test_invalid_host(monkeypatch, value):
    monkeypatch.setenv("CODEX_PREVIEW_HOST", value)
    with pytest.raises(SystemExit):
        preview_host()


def test_fail_closed(monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "wardrobe.onrender.com")
    monkeypatch.delenv("MIGRATION_DATABASE_URL", raising=False)
    monkeypatch.setenv("CODEX_PREVIEW_HOST", "")
    monkeypatch.setenv("FORMA_INVITE", "x" * 40)
    db = "postgresql://wardrobe_app:example@db.invalid/wardrobe?sslmode=verify-full"
    monkeypatch.setenv("DATABASE_URL", db)
    configure()
    for invalid in (db.replace("verify-full", "disable"), db.replace("wardrobe_app", "owner")):
        monkeypatch.setenv("DATABASE_URL", invalid)
        with pytest.raises(SystemExit):
            configure()
    monkeypatch.setenv("DATABASE_URL", db)
    monkeypatch.delenv("FORMA_INVITE")
    with pytest.raises(SystemExit):
        configure()
