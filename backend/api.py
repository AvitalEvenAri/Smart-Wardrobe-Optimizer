"""Local FastAPI service. Static client and private API share one origin."""

import os
from contextlib import asynccontextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID, uuid4

import sqlalchemy as sa
from fastapi import Depends, FastAPI, Form, HTTPException, Request, Response, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy.dialects.postgresql import insert
from starlette.middleware.gzip import GZipMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import FileResponse
from starlette.staticfiles import StaticFiles

from backend.advisor import interpret, purchase
from backend.auth import digest
from backend.cloud import preview_host
from backend.database import (
    engine_for,
    inspirations,
    items,
    looks,
    photos,
    plans,
    profiles,
    sessions,
    trips,
    users,
    wears,
)
from backend.export import export_closet
from backend.forecast import forecast
from backend.identity import COOKIE, check_role, router
from backend.inspiration import Bookmark, Reference, search
from backend.media import MAX_FILE, normalize
from backend.personal import Preferences, learn, local_today
from backend.preflight import legacy_row
from backend.rotation import analyze_closet
from backend.styling import complete, identity, rank
from backend.travel import Check, Trip, optimize
from backend.vision import analyze, thumbnail_outline
from models import ClothingItem
from storage import StorageError, decode_items
from weather_service import WeatherService

bearer = HTTPBearer(auto_error=False)
client_file = Path(__file__).resolve().parents[1] / "prototype" / "dist" / "live" / "index.html"


class ItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)
    name: str = Field(min_length=1, max_length=160)
    color: str = Field(default="", max_length=80)
    category: Literal[
        "Top",
        "Bottom",
        "Dress",
        "Outerwear",
        "Footwear",
        "Bag",
        "Accessory",
        "Activewear",
        "Swimwear",
        "Other",
    ]
    secondary_color: str = Field(default="", max_length=60)
    pattern: str = Field(default="", max_length=60)
    style_tag: str = Field(default="", max_length=60)
    season: str = Field(default="", max_length=60)
    material: str = Field(default="", max_length=60)
    subcategory: str = Field(default="", max_length=60)
    weather: int | None = Field(default=None, ge=1, le=5)
    formal_level: int | None = Field(default=None, ge=1, le=5)
    volume: int | None = Field(default=None, ge=1, le=2147483647)
    status: Literal["available", "laundry", "unavailable"] = "available"
    favorite: bool = False

    @field_validator(
        "name",
        "color",
        "subcategory",
        "secondary_color",
        "pattern",
        "style_tag",
        "season",
        "material",
    )
    @classmethod
    def no_nul(cls, value):
        if "\x00" in value:
            raise ValueError("Invalid text")
        return value


class ItemView(BaseModel):
    id: UUID
    name: str
    color: str
    category: str
    secondary_color: str
    pattern: str
    style_tag: str
    season: str
    material: str
    subcategory: str
    status: str
    favorite: bool
    photo_version: UUID | None
    created_at: datetime
    weather: int | None
    formal_level: int | None
    volume: int | None
    price_minor: int | None
    currency: str
    preference_score: int
    legacy_usage_count: int


class Profile(BaseModel):
    id: UUID
    locale: str


def authenticated(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
):
    unauthorized = HTTPException(
        401, "Authentication required", headers={"WWW-Authenticate": "Bearer"}
    )
    token = credentials.credentials if credentials else request.cookies.get(COOKIE, "")
    if len(token) != 43:
        raise unauthorized
    fingerprint = digest(token)
    with request.app.state.engine.begin() as db:
        check_role(db)
        db.execute(sa.select(sa.func.set_config("wardrobe.digest", fingerprint, True)))
        uid = db.scalar(
            sa.select(sessions.c.user_id).where(
                sessions.c.digest == fingerprint, sessions.c.expires_at > sa.func.now()
            )
        )
        if uid is None or request.headers.get("x-account", str(uid)) != str(uid):
            raise unauthorized
        yield db, uid, fingerprint


Auth = Annotated[tuple, Depends(authenticated, scope="function")]


@asynccontextmanager
async def lifespan(app):
    engine = engine_for()
    app.state.engine = engine
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(
    title="Smart Wardrobe", version="0.2.0", lifespan=lifespan, docs_url=None, redoc_url=None
)
PREVIEW_HOST = preview_host() if os.getenv("CODEX_PREVIEW_HOST") else None
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[PREVIEW_HOST] if PREVIEW_HOST else ["localhost", "127.0.0.1", "test"],
)
app.include_router(router)
app.mount(
    "/assets",
    GZipMiddleware(
        StaticFiles(directory=client_file.parent / "assets", check_dir=False), minimum_size=1024
    ),
    name="assets",
)


def public_file(filename: str, media_type: str):
    path = client_file.parent / filename
    if not path.is_file():
        raise HTTPException(503, "Build the web client first")
    return FileResponse(path, media_type=media_type)


@app.get("/icon-{size}.png", include_in_schema=False)
def app_icon(size: int):
    if size not in (180, 192, 512):
        raise HTTPException(404)
    return public_file(f"icon-{size}.png", "image/png")


@app.get("/sw.js", include_in_schema=False)
def worker():
    return public_file("sw.js", "text/javascript")


@app.get("/manifest.webmanifest", include_in_schema=False)
def manifest():
    return public_file("manifest.webmanifest", "application/manifest+json")


@app.exception_handler(sa.exc.SQLAlchemyError)
async def database_error(request: Request, exc):
    return JSONResponse({"detail": "Database unavailable"}, status_code=503)


@app.exception_handler(RequestValidationError)
async def invalid_input(request: Request, exc):
    return JSONResponse({"detail": "Invalid request"}, status_code=422)


@app.middleware("http")
async def private_responses(request: Request, call_next):
    if host := PREVIEW_HOST:
        # The private gateway terminates TLS. Never infer the origin from forwarded headers.
        if request.headers.get("host") != host:
            return Response(status_code=400)
        if request.method not in ("GET", "HEAD", "OPTIONS") and (
            request.headers.get("origin") != "https://" + host
            or request.headers.get("x-forma") != "1"
        ):
            return Response(status_code=403)
        request.scope["scheme"] = "https"
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if "authorization" not in request.headers or COOKIE in request.cookies:
            if request.headers.get("x-forma") != "1" or request.headers.get(
                "origin", str(request.base_url).rstrip("/")
            ) != str(request.base_url).rstrip("/"):
                return Response(status_code=403)
        if request.method in ("POST", "PUT", "PATCH"):
            limit = (
                MAX_FILE + 65536
                if request.headers.get("content-type", "").startswith("multipart/")
                else 65536
            )
            length = request.headers.get("content-length", "")
            if (
                not length.isdecimal()
                or len(length) > 10
                or int(length) > limit
                or "transfer-encoding" in request.headers
            ):
                return Response(status_code=413)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    public_asset = request.url.path.startswith("/assets/") and response.status_code in (200, 304)
    response.headers.update(
        {
            "Cache-Control": "public, max-age=31536000, immutable" if public_asset else "no-store",
            "Cross-Origin-Resource-Policy": "same-origin",
            "Permissions-Policy": "geolocation=(), microphone=(), payment=()",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "Content-Security-Policy": "default-src 'none'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        }
    )
    return response


@app.get("/", include_in_schema=False)
@app.get("/demo", include_in_schema=False)
def frontend(request: Request):
    if not client_file.is_file():
        raise HTTPException(503, "Build the web client first")
    html = client_file.read_text(encoding="utf-8")
    if request.url.path == "/":
        html = html.replace(
            "</head>",
            '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"></head>',
            1,
        )
        marker = "data-live data-invite" if os.getenv("FORMA_INVITE") else "data-live"
        html = html.replace("<html ", f"<html {marker} ", 1)
    return HTMLResponse(html)


@app.get("/health")
def health(request: Request):
    with request.app.state.engine.connect() as db:
        check_role(db)
    return {"status": "ok"}


@app.get("/api/v1/export")
def download(auth: Auth):
    return export_closet(auth[0], auth[1])


@app.get("/api/v1/me")
def me(auth: Auth) -> Profile:
    db, uid, _ = auth
    return db.execute(sa.select(users).where(users.c.id == uid)).mappings().one()


@app.delete("/api/v1/session", status_code=204)
def logout(auth: Auth):
    db, uid, fingerprint = auth
    db.execute(sessions.delete().where(sessions.c.user_id == uid, sessions.c.digest == fingerprint))
    response = Response(status_code=204)
    response.delete_cookie(COOKIE, path="/api/v1")
    return response


@app.get("/api/v1/items")
def list_items(auth: Auth, limit: int = 50, offset: int = 0) -> list[ItemView]:
    db, uid, _ = auth
    if not 1 <= limit <= 100 or offset < 0:
        raise HTTPException(422, "Invalid page")
    return (
        db.execute(
            sa.select(items)
            .where(items.c.user_id == uid)
            .order_by(items.c.created_at.desc(), items.c.id)
            .limit(limit)
            .offset(offset)
        )
        .mappings()
        .all()
    )


def owned(uid, item_id):
    return sa.and_(items.c.user_id == uid, items.c.id == item_id)


def found(row):
    if row is None:
        raise HTTPException(404, "Item not found")
    return row


@app.get("/api/v1/items/{item_id}")
def get_item(item_id: UUID, auth: Auth) -> ItemView:
    db, uid, _ = auth
    return found(db.execute(sa.select(items).where(owned(uid, item_id))).mappings().one_or_none())


def add(db, uid, data):
    values = data.model_dump()
    if data.volume is None and data.category in ("Top", "Bottom"):
        values["volume"] = ClothingItem(
            data.name,
            data.category,
            data.color or "unknown",
            data.weather or 1,
            data.formal_level or 1,
        ).volume
    return (
        db.execute(
            items.insert()
            .values(**values, user_id=uid, id=uuid4(), preference_score=10, legacy_usage_count=0)
            .returning(items)
        )
        .mappings()
        .one()
    )


@app.post("/api/v1/items", status_code=201)
def add_item(data: ItemInput, auth: Auth) -> ItemView:
    return add(auth[0], auth[1], data)


@app.put("/api/v1/items/{item_id}")
def replace_item(item_id: UUID, data: ItemInput, auth: Auth) -> ItemView:
    db, uid, _ = auth
    return found(
        db.execute(
            items.update().where(owned(uid, item_id)).values(**data.model_dump()).returning(items)
        )
        .mappings()
        .one_or_none()
    )


@app.delete("/api/v1/items/{item_id}", status_code=204)
def remove_item(item_id: UUID, auth: Auth):
    db, uid, _ = auth
    found(db.scalar(items.delete().where(owned(uid, item_id)).returning(items.c.id)))
    return Response(status_code=204)


def photo_fields(fields):
    try:
        return ItemInput.model_validate_json(fields)
    except ValidationError:
        raise HTTPException(422, "Invalid item") from None


def save_photo(db, uid, item_id, content, **values):
    # The garment and both image sizes commit or roll back together.
    updated = found(
        db.execute(
            items.update()
            .where(owned(uid, item_id))
            .values(**values, photo_version=uuid4())
            .returning(items)
        )
        .mappings()
        .one_or_none()
    )
    db.execute(
        insert(photos)
        .values(user_id=uid, item_id=item_id, **content)
        .on_conflict_do_update(index_elements=[photos.c.user_id, photos.c.item_id], set_=content)
    )
    return updated


@app.post("/api/v1/items/with-photo", status_code=201)
def create_with_photo(auth: Auth, photo: UploadFile, fields: Annotated[str, Form()]) -> ItemView:
    db, uid, _ = auth
    content = normalize(photo)
    row = add(db, uid, photo_fields(fields))
    return save_photo(db, uid, row["id"], content)


@app.put("/api/v1/items/{item_id}/photo")
def change_photo(
    item_id: UUID, auth: Auth, photo: UploadFile, fields: Annotated[str, Form()]
) -> ItemView:
    db, uid, _ = auth
    return save_photo(db, uid, item_id, normalize(photo), **photo_fields(fields).model_dump())


@app.get("/api/v1/items/{item_id}/photo")
def get_photo(item_id: UUID, auth: Auth, thumb: bool = False):
    db, uid, _ = auth
    col = photos.c.thumbnail if thumb else photos.c.image
    content = found(
        db.scalar(sa.select(col).where(photos.c.user_id == uid, photos.c.item_id == item_id))
    )
    return Response(content=content, media_type="image/webp")


@app.delete("/api/v1/items/{item_id}/photo")
def remove_photo(item_id: UUID, auth: Auth) -> ItemView:
    db, uid, _ = auth
    row = found(
        db.execute(
            items.update().where(owned(uid, item_id)).values(photo_version=None).returning(items)
        )
        .mappings()
        .one_or_none()
    )
    db.execute(photos.delete().where(photos.c.user_id == uid, photos.c.item_id == item_id))
    return row


@app.post("/api/v1/imports/legacy")
def import_legacy(auth: Auth, source: UploadFile, confirm: bool = False):
    """Only process the signed-in user's chosen file, never read a server path."""
    db, uid, _ = auth
    raw = source.file.read(2_000_001)
    if len(raw) > 2_000_000:
        raise HTTPException(413, "Import too large")
    try:
        rows = [legacy_row(i) for i in decode_items(raw)]
    except StorageError:
        raise HTTPException(422, "Invalid wardrobe file") from None
    if not rows or len(rows) > 2000:
        raise HTTPException(422, "Choose a wardrobe with 1–2000 items")
    existing = {
        r["id"]: r
        for r in db.execute(
            sa.select(items)
            .where(items.c.user_id == uid, items.c.id.in_([r["id"] for r in rows]))
            .with_for_update()
        ).mappings()
    }
    new = []
    for row in rows:
        if row["id"] not in existing:
            new.append(dict(user_id=uid, **row))
        elif any(existing[row["id"]][k] != v for k, v in row.items()):
            raise HTTPException(409, "Existing item was changed")
    if confirm and new:
        try:
            db.execute(items.insert(), new)
        except sa.exc.IntegrityError:
            raise HTTPException(409, "Check wardrobe changes") from None
    return {
        "total": len(rows),
        "new": len(new),
        "existing": len(existing),
        "duplicate_names": len(rows) - len({r["name"].strip().casefold() for r in rows}),
        "confirmed": confirm,
    }


class WeatherCity(BaseModel):
    city: str = Field(min_length=1, max_length=100)


@app.get("/api/v1/style/profile")
def profile(auth: Auth):
    db, uid, _ = auth
    return db.scalar(sa.select(profiles.c.preferences).where(profiles.c.user_id == uid))


@app.put("/api/v1/style/profile")
def save_profile(data: Preferences, auth: Auth):
    db, uid, _ = auth
    preferences = data.model_dump()
    db.execute(
        insert(profiles)
        .values(user_id=uid, preferences=preferences)
        .on_conflict_do_update(
            index_elements=[profiles.c.user_id], set_={"preferences": preferences}
        )
    )
    return preferences


class ForecastCity(WeatherCity):
    day: date
    hour: Literal[9, 14, 20]


@app.post("/api/v1/style/forecast")
def by_day(data: ForecastCity, auth: Auth):
    return forecast(data.city, data.day, data.hour)


class StyleContext(BaseModel):
    offset: int = Field(default=0, ge=-720, le=840)
    target: date | None = None
    occasion: Literal["casual", "work", "evening", "sport"] = "casual"
    weather: int = Field(default=3, ge=1, le=5)
    comfort: Literal[-1, 0, 1] = 0
    style: Literal["balanced", "minimal", "fresh"] = "balanced"
    locked: list[UUID] = Field(default_factory=list, max_length=9)


class StyleAction(BaseModel):
    offset: int = Field(default=0, ge=-720, le=840)
    event: str = Field(default="", max_length=100, pattern=r"^[^\x00]*$")
    pieces: list[UUID] = Field(min_length=1, max_length=9)
    action: Literal["save", "unsave", "rate", "wear", "undo", "plan", "cancel"]
    rating: Literal[-1, 0, 1] = 0
    reason: Literal["", "color", "comfort", "formal", "repeat", "style"] = ""
    day: date | None = None
    occasion: Literal["casual", "work", "evening", "sport"] = "casual"


@app.post("/api/v1/style/weather")
def weather(data: WeatherCity, auth: Auth):
    service = WeatherService(os.getenv("OPENWEATHER_API_KEY"))
    return {"score": service.get_weather_score(data.city)}


def influences(db, uid):
    return db.scalars(
        sa.select(inspirations.c.payload).where(
            inspirations.c.user_id == uid,
            inspirations.c.payload["influence"].as_boolean().is_(True),
        )
    )


@app.post("/api/v1/style/recommend")
def recommendations(data: StyleContext, auth: Auth):
    db, uid, _ = auth
    closet = db.execute(sa.select(items).where(items.c.user_id == uid).order_by(items.c.id)).all()
    votes = db.execute(
        sa.select(looks).where(looks.c.user_id == uid).order_by(looks.c.updated.desc())
    ).all()
    history = db.execute(
        sa.select(wears.c.day, wears.c.occasion, looks.c.pieces)
        .join(looks)
        .where(wears.c.user_id == uid)
        .order_by(wears.c.day.desc(), wears.c.look_id)
    ).all()
    prefs = Preferences(**(profile(auth) or {}))
    learned = learn(closet, votes, influences(db, uid)) if prefs.learn else None
    scheduled = (
        db.execute(
            sa.select(plans.c.day, plans.c.occasion, plans.c.event, looks.c.pieces)
            .join(looks)
            .where(plans.c.user_id == uid)
            .order_by(plans.c.day, plans.c.look_id)
        )
        .mappings()
        .all()
    )
    return {
        "plans": [dict(row) for row in scheduled],
        "signals": [[(k, v) for k, v in counter.most_common(5) if v > 0] for counter in learned]
        if learned
        else [[], []],
        "recommendations": rank(
            closet,
            data,
            {v.id: v for v in votes},
            history,
            data.target or local_today(data.offset),
            prefs.colors,
            learned,
        ),
        "looks": [
            {
                "id": v.id,
                "pieces": v.pieces,
                "rating": v.rating,
                "reason": v.reason,
                "saved": v.saved,
            }
            for v in votes
        ],
        "history": [dict(event._mapping) for event in history],
    }


@app.post("/api/v1/style/actions", status_code=204)
def style_action(data: StyleAction, auth: Auth):
    db, uid, _ = auth
    key = identity(data.pieces)
    today = local_today(data.offset)
    if data.action in ("plan", "cancel", "wear", "undo") and not data.day:
        raise HTTPException(422, "Date required")
    plan_key = sa.and_(plans.c.user_id == uid, plans.c.look_id == key, plans.c.day == data.day)
    if data.action == "cancel":
        db.execute(plans.delete().where(plan_key))
        return Response(status_code=204)
    if data.action == "plan" and data.day < today:
        raise HTTPException(422, "Select today or a future date")
    if data.action == "undo":
        db.execute(
            wears.delete().where(
                wears.c.user_id == uid, wears.c.look_id == key, wears.c.day == data.day
            )
        )
        return Response(status_code=204)
    if data.action == "unsave":
        db.execute(
            looks.update().where(looks.c.user_id == uid, looks.c.id == key).values(saved=False)
        )
        return Response(status_code=204)
    parts = db.execute(
        sa.select(items)
        .where(items.c.user_id == uid, items.c.id.in_(data.pieces))
        .with_for_update()
    ).all()
    if (
        len(parts) != len(data.pieces)
        or not complete(parts)
        or any(i.status != "available" for i in parts)
    ):
        raise HTTPException(422, "Unavailable or incomplete look")
    changes = {"updated": sa.func.now()}
    if data.action == "save":
        changes["saved"] = True
    if data.action == "rate":
        changes.update(rating=data.rating, reason=data.reason if data.rating < 0 else "")
    db.execute(
        insert(looks)
        .values(user_id=uid, id=key, pieces=data.pieces, **changes)
        .on_conflict_do_update(index_elements=[looks.c.user_id, looks.c.id], set_=changes)
    )
    if data.action == "plan":
        details = dict(occasion=data.occasion, event=data.event.strip())
        db.execute(
            insert(plans)
            .values(user_id=uid, look_id=key, day=data.day, **details)
            .on_conflict_do_update(
                index_elements=[plans.c.user_id, plans.c.look_id, plans.c.day], set_=details
            )
        )
    if data.action == "wear":
        if not data.day or data.day > today:
            raise HTTPException(422, "Wear date required")
        db.execute(plans.delete().where(plan_key))
        db.execute(
            insert(wears)
            .values(user_id=uid, look_id=key, day=data.day, occasion=data.occasion)
            .on_conflict_do_nothing()
        )
    return Response(status_code=204)


@app.post("/api/v1/recognize")
def recognize(auth: Auth, photo: UploadFile):
    db, uid, _ = auth
    content = normalize(photo)
    duplicate = db.scalar(
        sa.select(photos.c.item_id)
        .where(photos.c.user_id == uid, photos.c.thumbnail == content["thumbnail"])
        .limit(1)
    )
    return {"duplicate": duplicate, "regions": analyze(content["image"])}


@app.get("/api/v1/travel")
def travel(auth: Auth):
    db, uid, _ = auth
    row = db.execute(sa.select(trips).where(trips.c.user_id == uid)).first()
    return dict(**row.payload, revision=row.revision) if row else None


@app.put("/api/v1/travel")
def save_trip(data: Trip, auth: Auth):
    db, uid, _ = auth
    closet = db.execute(sa.select(items).where(items.c.user_id == uid).order_by(items.c.id)).all()
    if not data.weights.keys() <= {i.id for i in closet}:
        raise HTTPException(422, "Unknown item")
    votes = db.execute(sa.select(looks).where(looks.c.user_id == uid)).all()
    history = db.execute(
        sa.select(wears.c.day, looks.c.pieces).join(looks).where(wears.c.user_id == uid)
    ).all()
    prefs = Preferences(**(profile(auth) or {}))
    result = optimize(
        data, closet, prefs, votes, history, influences(db, uid) if prefs.learn else ()
    )
    payload = jsonable_encoder(dict(trip=data.model_dump(exclude={"revision"}), **result))
    revision = uuid4()
    if data.revision:
        statement = trips.update().where(trips.c.user_id == uid, trips.c.revision == data.revision)
    else:
        statement = insert(trips).values(user_id=uid).on_conflict_do_nothing()
    if not db.scalar(
        statement.values(revision=revision, payload=payload).returning(trips.c.revision)
    ):
        raise HTTPException(409, "Reload trip")
    return dict(**payload, revision=revision)


@app.patch("/api/v1/travel")
def check_item(data: Check, auth: Auth):
    db, uid, _ = auth
    key = sa.and_(trips.c.user_id == uid, trips.c.revision == data.revision)
    row = db.execute(sa.select(trips).where(key).with_for_update()).first()
    if not row:
        raise HTTPException(409, "Reload trip")
    item = str(data.item)
    if item not in row.payload["packing"]:
        raise HTTPException(422, "Not in packing list")
    checked = set(row.payload["checked"])
    if data.packed:
        checked.add(item)
    else:
        checked.discard(item)
    payload = dict(row.payload, checked=sorted(checked))
    db.execute(trips.update().where(key).values(payload=payload))
    return dict(**payload, revision=row.revision)


@app.delete("/api/v1/travel/{revision}", status_code=204)
def clear_trip(revision: UUID, auth: Auth):
    db, uid, _ = auth
    if not db.execute(
        trips.delete().where(trips.c.user_id == uid, trips.c.revision == revision)
    ).rowcount:
        raise HTTPException(409, "Reload trip")
    return Response(status_code=204)


@app.post("/api/v1/inspiration/search")
def similar(data: Reference, auth: Auth):
    db, uid, _ = auth
    closet = db.execute(
        sa.select(items).where(items.c.user_id == uid).order_by(items.c.favorite.desc(), items.c.id)
    ).all()

    def load_shapes(ids):
        rows = db.execute(
            sa.select(photos.c.item_id, photos.c.thumbnail).where(
                photos.c.user_id == uid, photos.c.item_id.in_(ids)
            )
        )
        return {key: thumbnail_outline(image) for key, image in rows}

    return search(data, closet, load_shapes)


@app.get("/api/v1/inspiration")
def collection(auth: Auth):
    db, uid, _ = auth
    rows = db.execute(
        sa.select(inspirations)
        .where(inspirations.c.user_id == uid)
        .order_by(inspirations.c.created_at.desc())
    )
    return [dict(id=row.id, **row.payload) for row in rows]


@app.post("/api/v1/inspiration", status_code=201)
def bookmark(data: Bookmark, auth: Auth):
    db, uid, _ = auth
    key = uuid4()
    db.execute(inspirations.insert().values(user_id=uid, id=key, payload=data.model_dump()))
    return dict(id=key, **data.model_dump())


@app.delete("/api/v1/inspiration/{key}", status_code=204)
def forget(key: UUID, auth: Auth):
    db, uid, _ = auth
    if not db.execute(
        inspirations.delete().where(inspirations.c.user_id == uid, inspirations.c.id == key)
    ).rowcount:
        raise HTTPException(404, "Not found")
    return Response(status_code=204)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=320)
    context: StyleContext


def advisor_closet(auth: Auth):
    db, uid, _ = auth
    return db.execute(
        sa.select(items).where(items.c.user_id == uid).order_by(items.c.favorite.desc(), items.c.id)
    ).all()


@app.post("/api/v1/style/chat")
def chat(data: ChatRequest, auth: Auth):
    reply = interpret(
        data.message, data.context, advisor_closet(auth), local_today(data.context.offset)
    )
    if "issue" not in reply:
        reply["options"] = recommendations(reply["context"], auth)["recommendations"]
    return reply


@app.post("/api/v1/style/purchase")
def evaluate_purchase(data: ItemInput, auth: Auth):
    if not data.color:
        raise HTTPException(422, "Color required")
    return purchase(data, advisor_closet(auth))


class Cost(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    price_minor: int | None = Field(ge=0, le=2147483647)
    currency: Literal["ILS", "EUR", "USD", "GBP"]


@app.patch("/api/v1/items/{item_id}/cost")
def set_cost(item_id: UUID, data: Cost, auth: Auth) -> ItemView:
    db, uid, _ = auth
    return found(
        db.execute(
            items.update().where(owned(uid, item_id)).values(**data.model_dump()).returning(items)
        )
        .mappings()
        .one_or_none()
    )


@app.post("/api/v1/items/{item_id}/clean")
def clean(item_id: UUID, auth: Auth) -> ItemView:
    db, uid, _ = auth
    return found(
        db.execute(
            items.update()
            .where(owned(uid, item_id), items.c.status == "laundry")
            .values(status="available")
            .returning(items)
        )
        .mappings()
        .one_or_none()
    )


class Rotation(BaseModel):
    offset: int = Field(ge=-720, le=840)
    limit: int = Field(ge=2, le=12)
    occasion: Literal["all", "casual", "work", "evening", "sport"]


@app.post("/api/v1/style/rotation")
def rotation(data: Rotation, auth: Auth):
    db, uid, _ = auth
    today = local_today(data.offset)

    def events(table):
        return db.execute(
            sa.select(table.c.day, looks.c.pieces)
            .join(looks)
            .where(table.c.user_id == uid)
            .order_by(table.c.day, table.c.look_id)
        ).all()

    return analyze_closet(
        advisor_closet(auth),
        events(wears),
        events(plans),
        today,
        Preferences(**(profile(auth) or {})).colors,
        data.limit,
        data.occasion,
    )
