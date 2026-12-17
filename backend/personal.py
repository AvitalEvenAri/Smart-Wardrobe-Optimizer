"""Explainable preferences derived anew from current feedback, never image data."""

from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    occasion: Literal["casual", "work", "evening", "sport"] = "casual"
    comfort: Literal[-1, 0, 1] = 0
    style: Literal["balanced", "minimal", "fresh"] = "balanced"
    colors: list[
        Literal[
            "black",
            "white",
            "navy",
            "cream",
            "blue",
            "pink",
            "green",
            "red",
            "brown",
            "grey",
            "purple",
            "yellow",
        ]
    ] = Field(default_factory=list, max_length=5)
    learn: bool = True


def local_today(offset):
    return (datetime.now(UTC) + timedelta(minutes=offset)).date()


ALIASES = dict(
    zip(
        "שחור לבן שמנת כחול ורוד ירוק אדום חום אפור סגול צהוב".split(),
        "black white cream blue pink green red brown grey purple yellow".split(),
        strict=True,
    )
)
ALIASES.update(
    {"כחול כהה": "navy", "gray": "grey", "תכלת": "blue", "כתום": "orange", "טורקיז": "teal"}
)


def tone(item):
    value = item.color.strip().casefold()
    return ALIASES.get(value, value)


def learn(items, votes, inspirations=()):
    by_id = {i.id: i for i in items}
    colors, tags = Counter(), Counter()
    for vote in votes:
        parts = [by_id[i] for i in vote.pieces if i in by_id]
        if vote.rating > 0 or vote.reason == "color":
            for c in {tone(i) for i in parts if tone(i)}:
                colors[c] += vote.rating
        if vote.rating > 0 or vote.reason == "style":
            for tag in {i.style_tag.strip().casefold() for i in parts if i.style_tag.strip()}:
                tags[tag] += vote.rating
    for ref in inspirations:
        if not ref.get("influence"):
            continue
        for value in {piece["color"].casefold() for piece in ref["pieces"] if piece["color"]}:
            colors[ALIASES.get(value, value)] += 1
        if ref["style_tag"]:
            tags[ref["style_tag"].casefold()] += 1
    return colors, tags
