"""Same-origin local browser access, alongside the original bearer API."""

import os
import secrets
import time
from collections import deque
from threading import Lock
from typing import Literal

import sqlalchemy as sa
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr, field_validator

from backend.auth import digest
from backend.database import accounts, sessions

COOKIE = "forma_session"
router = APIRouter(prefix="/api/v1")
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe(32))
attempts = deque()
guard = Lock()


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=48)
    invite: SecretStr | None = Field(default=None, max_length=256)
    password: SecretStr = Field(min_length=10, max_length=128)
    locale: Literal["he", "en"] = "he"

    @field_validator("username")
    @classmethod
    def normalize(cls, value):
        value = value.strip().casefold()
        if not 3 <= len(value) <= 48 or not all(c.isalnum() or c in "._-" for c in value):
            raise ValueError("Invalid username")
        return value


def check_role(db):
    if not db.scalar(
        sa.text("""SELECT row_security_active('users')
            AND row_security_active('clothing_items') AND row_security_active('sessions')
            AND row_security_active('accounts') AND row_security_active('item_photos')
            AND row_security_active('style_looks') AND row_security_active('wear_events')
            AND row_security_active('style_profiles') AND row_security_active('outfit_plans') AND row_security_active('travel_plans') AND row_security_active('inspirations')""")
    ):
        raise HTTPException(503, "Database role misconfigured")


def budget():
    # Local single-process server, bounded attempts across registration and login.
    with guard:
        now = time.monotonic()
        while attempts and attempts[0] < now - 60:
            attempts.popleft()
        if len(attempts) >= 20:
            raise HTTPException(429, "Try again later")
        attempts.append(now)


def establish(request, response, data, *, register):
    budget()
    if register and (invite := os.getenv("FORMA_INVITE")):
        supplied = data.invite.get_secret_value() if data.invite else ""
        if not secrets.compare_digest(invite.encode(), supplied.encode()):
            raise HTTPException(403, "Private registration")
    secret = data.password.get_secret_value()
    login = digest(data.username)
    token = secrets.token_urlsafe(32)
    with request.app.state.engine.begin() as db:
        check_role(db)
        db.execute(sa.select(sa.func.set_config("wardrobe.login", login, True)))
        if register:
            try:
                uid = db.scalar(
                    sa.select(
                        sa.func.public.register_wardrobe(login, hasher.hash(secret), data.locale)
                    )
                )
            except sa.exc.IntegrityError:
                raise HTTPException(409, "Account unavailable") from None
        else:
            account = db.execute(sa.select(accounts).where(accounts.c.login == login)).one_or_none()
            try:
                hasher.verify(account.password_hash if account else dummy, secret)
            except VerificationError:
                raise HTTPException(401, "Invalid credentials") from None
            if not account:
                raise HTTPException(401, "Invalid credentials")
            uid = account.user_id
        db.execute(
            sessions.insert().values(
                user_id=uid,
                digest=digest(token),
                expires_at=sa.func.now() + sa.text("interval '8 hours'"),
            )
        )
    response.set_cookie(
        COOKIE,
        token,
        max_age=28800,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="strict",
        path="/api/v1",
    )
    return {"id": uid}


@router.post("/register", status_code=201)
def register(data: Credentials, request: Request, response: Response):
    return establish(request, response, data, register=True)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response):
    return establish(request, response, data, register=False)
