"""Portable per-account archive. No login, cookie or password material."""

import json
from tempfile import SpooledTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile

import sqlalchemy as sa
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

from backend.database import inspirations, items, looks, photos, plans, profiles, trips, wears


def export_closet(db, uid):
    out = SpooledTemporaryFile(max_size=2**20)
    try:
        with ZipFile(out, "w", compression=ZIP_DEFLATED) as archive:
            for table in (items, looks, wears, profiles, plans, trips, inspirations):
                columns = [c for c in table.c if c.name != "user_id"]
                rows = db.execute(sa.select(*columns).where(table.c.user_id == uid)).mappings()
                archive.writestr(
                    table.name + ".json",
                    json.dumps([dict(row) for row in rows], ensure_ascii=False, default=str),
                )
            pictures = sa.select(photos.c.item_id, photos.c.image).where(photos.c.user_id == uid)
            for key, picture in (
                db.execution_options(stream_results=True).execute(pictures).yield_per(1)
            ):
                archive.writestr(f"photos/{key}.webp", picture)
        out.seek(0)
    except Exception:
        out.close()
        raise

    return StreamingResponse(
        iter(lambda: out.read(65536), b""),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="forma-closet.zip"'},
        background=BackgroundTask(out.close),
    )
