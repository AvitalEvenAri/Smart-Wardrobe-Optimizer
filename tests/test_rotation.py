from datetime import date, timedelta
from types import SimpleNamespace as Row
from uuid import uuid4

from backend.rotation import analyze_closet

today = date(2026, 12, 17)


def item(category, status="available", weather=3):
    return Row(
        id=uuid4(),
        category=category,
        status=status,
        formal_level=2,
        weather=weather,
        color="navy",
        style_tag="Minimal",
        favorite=False,
        preference_score=10,
    )


def summary(items, history=(), plans=(), limit=4, occasion="all"):
    return analyze_closet(items, history, plans, today, [], limit, occasion)


def event(*items, offset=0):
    return Row(day=today + timedelta(days=offset), pieces=[i.id for i in items])


def test_capsule_respects_size_and_compatibility():
    closet = [
        item("Top"),
        item("Bottom"),
        item("Top"),
        item("Bottom"),
        item("Dress"),
        item("Top", "laundry"),
    ]
    cap = summary(closet)["capsule"]
    assert len(cap["ids"]) == 4 and len(cap["looks"]) == 4
    assert all(set(look) <= set(cap["ids"]) for look in cap["looks"])
    assert len(summary(closet[:4], limit=2)["capsule"]["ids"]) == 2
    assert len(summary(closet, limit=2)["capsule"]["looks"]) == 1
    assert not summary(closet, occasion="evening")["capsule"]["ids"]
    assert summary([item("Top"), item("Bottom", weather=1)])["gaps"][0]["reason"] == "mismatch"
    assert summary([item("Dress", weather=None)])["capsule"]["partial"] == 1


def test_gap_is_not_a_purchase_instruction():
    a, b = item("Top"), item("Bottom", "laundry")
    assert summary([a])["gaps"] == [dict(category="Bottom", reason="missing")]
    assert summary([a, b])["gaps"][0]["reason"] == "laundry"
    b.status = "unavailable"
    assert summary([a, b])["gaps"][0]["reason"] == "unavailable"
    assert not summary([a, b])["laundry"]


def test_laundry_priority_and_time_boundary():
    a, b, c = item("Bottom"), item("Top", "laundry"), item("Bag", "laundry")
    rows = summary([a, b, c], plans=[event(c, offset=6), event(b, offset=7)])["laundry"]
    assert rows == [dict(id=c.id, unlocks=0, planned=1), dict(id=b.id, unlocks=1, planned=0)]


def test_actual_style_and_challenges_ignore_plans_repeats_and_missing_bases():
    a, b, c = item("Top"), item("Bottom"), item("Bottom")
    days = [
        event(a, b),
        event(a, b, offset=-1),
        event(a, c, offset=-2),
        event(a, b, offset=-90),
        event(a, c, offset=1),
    ]
    r = summary([a, b, c], days, [event(a, c)])
    assert r["variety"] == r["remix"] == 2
    assert r["colors"] == [("navy", 3)] and r["tags"] == [("minimal", 3)]
    assert summary([a], days)["variety"] == 0


def test_remix_suggests_a_new_pair_this_week_and_dresses_do_not_advance_it():
    a, b, c, d = item("Top"), item("Bottom"), item("Bottom"), item("Dress")
    closet = [a, b, c, d]
    report = summary(closet, [event(a, b), event(a, c, offset=-8)])
    assert set(report["remix_look"]) == {a.id, c.id}
    assert summary(closet, [event(d)])["remix"] == 0
    assert summary(closet, [event(a, b), event(a, c)])["remix_look"] is None
