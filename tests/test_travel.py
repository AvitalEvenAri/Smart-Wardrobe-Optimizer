from datetime import date
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from backend.personal import Preferences
from backend.travel import Trip, optimize


def piece(category, **fields):
    data = dict(
        category=category,
        id=uuid4(),
        status="available",
        weather=3,
        formal_level=2,
        color="blue",
        favorite=False,
        style_tag="",
        preference_score=10,
    )
    return SimpleNamespace(**(data | fields))


def plan(items, days=2, **options):
    data = dict(
        start=date(2030, 1, 1), days=[dict(city="A", weather=3)] * days, limit=8, grams=3000
    )
    return optimize(Trip(**(data | options)), items, Preferences(), [], [])


def test_caps_reuse_and_wash():
    top, base, other = piece("Top"), piece("Bottom"), piece("Top", status="laundry")
    closet = [top, base, other]
    assert plan(closet)["covered"] == 1
    assert plan(closet, grams=629)["covered"] == 0
    assert plan(closet, limit=1)["covered"] == 0
    result = plan(closet, 31, laundry=1)
    assert result["covered"] == 31 and result["grams"] == 630
    assert result["schedule"][-1]["day"] == date(2030, 1, 31)
    assert set(result["packing"]) == {top.id, base.id}


def test_weight_vs_count():
    dress, top, bottom = piece("Dress"), piece("Top"), piece("Bottom")
    closet = [dress, top, bottom]
    options = dict(laundry=1, weights={dress.id: 800})
    assert plan(closet, **options)["grams"] == 630
    assert plan(closet, priority="count", **options)["packing"] == {dress.id: 800}


def test_constraints_and_missing_information():
    assert not plan([piece("Dress", weather=1)])["covered"]
    assert not plan([piece("Dress", formal_level=5)])["covered"]
    assert plan([piece("Dress", weather=None)])["covered"] == 1
    assert not plan([])["packing"]
    with pytest.raises(ValidationError):
        plan([], 32)
    with pytest.raises(ValidationError):
        plan([], weights={uuid4(): -1})


def test_long_trip_preserves_clean_tops_despite_similar_shoes():
    closet = (
        [piece("Top") for _ in range(15)]
        + [piece("Footwear") for _ in range(14)]
        + [piece("Bottom")]
    )
    result = plan(closet, 15, grams=5000, limit=17)
    assert result["covered"] == 15 and len(result["packing"]) == 17
