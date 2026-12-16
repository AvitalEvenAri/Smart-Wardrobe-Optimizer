from base64 import b64decode
from datetime import date
from io import BytesIO
from types import SimpleNamespace as Row
from uuid import uuid4

from PIL import Image, ImageDraw

from backend.api import StyleContext
from backend.styling import identity, rank
from backend.vision import analyze


def piece(category, weather=3, color="blue", status="available"):
    return Row(
        id=uuid4(),
        category=category,
        weather=weather,
        formal_level=2,
        color=color,
        status=status,
        style_tag="",
        preference_score=10,
        favorite=False,
    )


def test_temperature_and_locks():
    shirt, cold, hot, dirty = (
        piece("Top"),
        piece("Bottom", 1),
        piece("Bottom", 5),
        piece("Dress", status="laundry"),
    )
    items = [shirt, cold, hot, dirty]

    def looks(**kwargs):
        return rank(items, StyleContext(**kwargs), {}, [], date.today())

    assert looks(weather=1)[0]["pieces"] == [shirt.id, cold.id]
    assert looks(weather=5)[0]["pieces"] == [shirt.id, hot.id]
    assert looks(locked=[cold.id, hot.id]) == []
    assert looks(locked=[dirty.id]) == []
    assert len(looks(locked=[hot.id])) == 1
    assert "weatherGap" in looks(locked=[hot.id], weather=1)[0]["reasons"]


def test_feedback_and_repetition():
    a, b, c = piece("Top"), piece("Top"), piece("Bottom", color="white")
    day = date.today()
    key = identity([c.id, a.id])
    assert key == identity([a.id, c.id])
    assert rank([a, b, c], StyleContext(), {key: Row(rating=-1, saved=False)}, [], day)[0][
        "pieces"
    ] == [b.id, c.id]
    assert rank(
        [a, b, c], StyleContext(style="fresh"), {}, [Row(day=day, pieces=[a.id, c.id])], day
    )[0]["pieces"] == [b.id, c.id]


def test_segment_two_objects_and_transparency():
    img = Image.new("RGB", (360, 200), "white")
    draw = ImageDraw.Draw(img)
    draw.ellipse((20, 20, 140, 155), fill="red")
    draw.rectangle((210, 30, 310, 160), fill="blue")
    buf = BytesIO()
    img.save(buf, "PNG")
    first, second = analyze(buf.getvalue())
    assert first["colors"] == ["red"]
    assert second["colors"] == ["blue"]
    assert "category" not in second
    crop = Image.open(BytesIO(b64decode(first["photo"])))
    assert crop.width < 160 and crop.getpixel((0, 0))[3] == 0


def test_blank_image_has_no_guess():
    buf = BytesIO()
    Image.new("RGB", (100, 100), "white").save(buf, "PNG")
    assert not analyze(buf.getvalue())


def test_stripes_and_secondary_color():
    pic = Image.new("RGB", (220, 220), "white")
    draw = ImageDraw.Draw(pic)
    for i in range(16):
        draw.rectangle((30, 30 + 10 * i, 190, 39 + 10 * i), fill="black" if i % 2 else "yellow")
    buf = BytesIO()
    pic.save(buf, "PNG")
    result = analyze(buf.getvalue())[0]
    assert result["striped"] and set(result["colors"]) == {"black", "yellow"}


def test_ambiguous_skirt_and_paired_shoes_abstain():
    from pathlib import Path

    with Image.open(Path(__file__).parents[1] / "prototype/src/assets/closet.webp") as sheet:
        for x in (512, 1024):
            buf = BytesIO()
            sheet.crop((x, 512, x + 512, 1024)).save(buf, "WEBP")
            assert "category" not in analyze(buf.getvalue())[0]
