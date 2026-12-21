from datetime import date
from types import SimpleNamespace
from uuid import uuid4

from backend.advisor import interpret, purchase
from backend.api import StyleContext


def garment(category="Bottom", name="חצאית סאטן", color="black", **overrides):
    return SimpleNamespace(
        **(
            dict(
                id=uuid4(),
                name=name,
                category=category,
                color=color,
                weather=3,
                formal_level=2,
                subcategory="",
                status="available",
            )
            | overrides
        )
    )


def ask(message, items=(), ctx=None):
    return interpret(message, ctx or StyleContext(), items, date(2028, 2, 28))


def test_date_and_followup():
    skirt = garment()
    ctx = ask(
        "יש לי מחר דייט בערב, אני רוצה משהו אלגנטי אבל לא מתאמץ עם החצאית השחורה שלי",
        [skirt, garment(name="מכנסיים")],
    )["context"]
    assert ctx.target == date(2028, 2, 29) and ctx.locked == [skirt.id]
    assert ctx.style == "minimal" and ctx.occasion == "evening"
    result = ask("another for cold weather", [skirt], ctx)
    assert result["another"] and result["context"].weather == 2
    assert result["context"].locked == [skirt.id] and result["context"].target == ctx.target
    assert not ask("unlock", [skirt], ctx)["context"].locked


def test_ambiguity_and_missing():
    assert (
        ask("my black skirt", [garment(name="skirt"), garment(name="pleated skirt")])["issue"]
        == "choose"
    )
    assert ask("חצאית", [garment(status="laundry")])["issue"] == "unavailable"
    assert ask("black skirt", [garment(name="pants")])["issue"] == "missing"
    assert ask("without a dress")["issue"] == "clarify"
    assert ask("office tomorrow")["context"].occasion == "work"
    assert ask("unknown")["issue"] == "clarify"


def test_purchase_duplicates_and_limits():
    candidate = garment("Top", "Polo", "navy")
    other = garment("Top", "Shirt", "כחול כהה", status="laundry")
    closet = [
        other,
        garment(),
        garment(weather=1),
        garment(formal_level=None),
        garment(status="laundry"),
    ]
    result = purchase(candidate, closet)
    assert result["checked"] == 3 and result["compatible"] == 2 and result["partial"] == 1
    assert result["score"] == 67 and result["similar"] == [other.id]
    assert result["examples"][0] == [closet[1].id]
    assert purchase(candidate, [])["score"] is None
    assert (
        purchase(garment("Bag"), [garment("Top"), garment(), garment("Dress")])["compatible"] == 2
    )
    assert purchase(garment("Dress"), [garment("Footwear"), garment("Outerwear")])["checked"] == 2


def test_uncertain_matches_and_temperature_language():
    candidate = garment("Top", "shirt", "red")
    result = purchase(candidate, [garment(), garment(weather=None)])
    assert result["supported"] == 50 and result["score"] == 100
    assert purchase(candidate, [])["missing_partner"] == "Bottom"
    assert ask("לא שמלה")["issue"] == "clarify"
    assert ask("today or tomorrow")["issue"] == "clarify"
    ctx = ask("יותר חם")["context"]
    assert ctx.comfort == -1 and ctx.weather == 3
    assert ask("hot weather")["context"].weather == 5
