"""Bounded packing search. Coverage first, then weight or count, then preference."""

from datetime import date, timedelta
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.personal import learn
from backend.styling import DRESS, rank
from outfits import candidates

GRAMS = {
    "Top": 180,
    "Bottom": 450,
    "Dress": 350,
    "Footwear": 750,
    "Outerwear": 800,
    "Activewear": 250,
}


class Day(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    city: str = Field(min_length=1, max_length=80, pattern=r"^[^\x00]+$")
    occasion: Literal["casual", "work", "sport", "evening"] = "casual"
    weather: int | None = Field(default=None, ge=1, le=5)
    source: Literal["manual", "forecast"] = "manual"
    detail: str = Field(default="", max_length=150, pattern=r"^[^\x00]*$")


class Trip(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start: date
    days: list[Day] = Field(min_length=1, max_length=31)
    laundry: int = Field(default=0, ge=0, le=31)
    limit: int = Field(ge=1, le=100)
    grams: int = Field(ge=1, le=50000)
    priority: Literal["weight", "count"] = "weight"
    weights: dict[UUID, int] = Field(default_factory=dict, max_length=500)
    carry: bool = False
    revision: UUID | None = None

    @model_validator(mode="after")
    def bounds(self):
        if (date.max - self.start).days < len(self.days) - 1 or any(
            not 1 <= w <= 30000 for w in self.weights.values()
        ):
            raise ValueError("Invalid date or weight")
        return self


class Check(BaseModel):
    item: UUID
    packed: bool
    revision: UUID


def optimize(trip, items, prefs, votes, history, inspirations=()):
    inventory = {i.id: i for i in items if i.status == "available" and i.category in GRAMS}
    weights = {k: trip.weights.get(k, GRAMS[i.category]) for k, i in inventory.items()}
    learned = learn(items, votes, inspirations) if prefs.learn else None
    ratings = {v.id: v for v in votes}
    # One clean base per day. Separate the suitcase from items worn since laundry.
    states = {(frozenset(), frozenset()): (0, 0, 0, [])}

    def quality(pair):
        (bag, _), (covered, grams, cost, _) = pair
        return (
            -covered,
            *((grams, len(bag)) if trip.priority == "weight" else (len(bag), grams)),
            cost,
        )

    cache = {}
    for n, day in enumerate(trip.days):
        when = trip.start + timedelta(days=n)
        key = (day.weather, day.occasion, min(n, 8) if history else 0)
        if key not in cache:
            ctx = prefs.model_copy(
                update=dict(occasion=day.occasion, weather=day.weather or 3, locked=[])
            )
            warmth = max(1, min(5, ctx.weather + prefs.comfort))
            pool = [
                i
                for i in inventory.values()
                if (not day.weather or not i.weather or abs(i.weather - warmth) <= 1)
                and (
                    i.category not in ("Top", "Bottom", "Dress")
                    or not i.formal_level
                    or abs(i.formal_level - DRESS[day.occasion]) <= 1
                )
            ]
            options = rank(pool, ctx, ratings, history, when, prefs.colors, learned)
            # Reuse the CLI's exact weather/formality matching, retaining light
            # alternatives even when they fall outside the stylist's top twelve.
            bands = candidates(pool, ctx.weather, DRESS[day.occasion])
            exact = {i.id for group in bands for i in group}
            # Limit interchangeable layers so a dozen similar shoes cannot
            # crowd out fresh tops for a long stretch without laundry.
            light = []
            for category in GRAMS:
                group = [i for i in pool if i.category == category]
                count = 31 if category in ("Dress", "Top") else 1
                light.extend(
                    sorted(group, key=lambda i: (weights[i.id], i.id not in exact))[:count]
                )
            options += rank(light, ctx, ratings, history, when, prefs.colors, learned, limit=31)
            cache[key] = list({v["id"]: v for v in options}.values())
        options = cache[key]
        next_states = {}
        for (bag, dirty), (covered, total, cost, path) in states.items():
            if trip.laundry and n % trip.laundry == 0:
                dirty = frozenset()
            for pos, look in enumerate([*options, None]):
                ids = frozenset(look["pieces"]) if look else frozenset()
                if dirty & ids or len(bag | ids) > trip.limit:
                    continue
                grams = total + sum(weights[k] for k in ids - bag)
                if grams > trip.grams:
                    continue
                used = frozenset(
                    k for k in ids if inventory[k].category in ("Dress", "Top", "Activewear")
                )
                state = (bag | ids, dirty | used)
                record = (
                    covered + bool(look),
                    grams,
                    cost + pos,
                    path + [dict(day=when, look=look)],
                )
                if state not in next_states or quality((state, record)) < quality(
                    (state, next_states[state])
                ):
                    next_states[state] = record
        states = dict(sorted(next_states.items(), key=quality)[:96])
    (bag, _), (covered, total, _, schedule) = min(states.items(), key=quality)
    return dict(
        schedule=schedule,
        grams=total,
        covered=covered,
        packing={k: weights[k] for k in inventory if k in bag},
        checked=[],
    )
