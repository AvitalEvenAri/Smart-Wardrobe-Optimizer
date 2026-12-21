"""Check public delivery independently of the private database."""

import os
import re
import struct

import httpx
import pytest

from backend.api import app, client_file


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    if not client_file.exists() and not os.getenv("LIVE_BROWSER"):
        pytest.skip("Build the hosted client with npm run build")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app), base_url="http://test"
    ) as session:
        yield session


@pytest.mark.anyio
async def test_install_metadata(client):
    root = await client.get("/")
    assert 'rel="manifest"' in root.text and 'href="/icon-180.png"' in root.text
    assert 'rel="manifest"' not in (await client.get("/demo")).text
    manifest = await client.get("/manifest.webmanifest")
    assert manifest.headers["content-type"].startswith("application/manifest+json")
    data = manifest.json()
    assert data["start_url"] == data["scope"] == "/"
    assert data["display"] == "standalone"
    assert {icon["src"] for icon in data["icons"]} == {"/icon-192.png", "/icon-512.png"}
    for size in [180, 192, 512]:
        icon = await client.get(f"/icon-{size}.png")
        assert icon.headers["content-type"] == "image/png"
        assert struct.unpack(">II", icon.content[16:24]) == (size, size)
    worker = await client.get("/sw.js")
    assert worker.headers["content-type"].startswith("text/javascript")
    assert worker.headers["cache-control"] == "no-store"


@pytest.mark.anyio
async def test_asset_boundary(client):
    root = await client.get("/")
    assert "script-src 'self';" in root.headers["content-security-policy"]
    assert root.headers["cache-control"] == "no-store"
    (script,) = re.findall(r'<script [^>]*src="(/assets/[^"]+\.js)"', root.text)
    asset = await client.get(script, headers={"accept-encoding": "gzip"})
    assert asset.status_code == 200 and asset.headers["content-encoding"] == "gzip"
    assert "immutable" in asset.headers["cache-control"]
    for path in ("/assets/missing.js", "/assets/%2e%2e/index.html", "/icon-21.png"):
        response = await client.get(path)
        assert response.status_code == 404
        assert response.headers["cache-control"] == "no-store"
    blocked = await client.post("/api/v1/login")
    assert blocked.status_code == 403 and blocked.headers["cache-control"] == "no-store"


@pytest.mark.anyio
async def test_incomplete_build(client, monkeypatch, tmp_path):
    monkeypatch.setattr("backend.api.client_file", tmp_path / "index.html")
    for path in ("/", "/sw.js", "/icon-180.png", "/manifest.webmanifest"):
        response = await client.get(path)
        assert response.status_code == 503
        assert response.headers["cache-control"] == "no-store"
