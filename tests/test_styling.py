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


def test_generalization_and_opt_out_inputs():
    from backend.personal import learn

    first = piece("Top", color="blue")
    new = piece("Top", color="כחול")
    alt = piece("Top", color="red")
    bottom = piece("Bottom", color="black")
    learned = learn([first], [Row(pieces=[first.id], rating=1, reason="")])
    args = ([alt, new, bottom], StyleContext(), {}, [], date.today())
    assert rank(*args)[0]["pieces"][0] == alt.id
    suggested = rank(*args, learned=learned)[0]
    assert suggested["pieces"][0] == new.id and "learned" in suggested["reasons"]
    assert "palette" in rank(*args, preferred=["blue"])[0]["reasons"]
    assert not any(learn([first], [Row(pieces=[first.id], rating=-1, reason="comfort")]))
    assert learn([first], [Row(pieces=[first.id], rating=-1, reason="color")])[0]["blue"] == -1


def test_city_day_and_time(monkeypatch):
    from backend import forecast

    def response(url, **params):
        if "geocoding" in url:
            return {"results": [dict(name="Haifa", country_code="IL", latitude=32, longitude=35)]}
        assert params["timezone"] == "auto"
        return {
            "hourly": {
                "time": ["2030-01-02T09:00", "2030-01-02T20:00"],
                "apparent_temperature": [29, 8],
                "precipitation_probability": [0, 65],
            }
        }

    monkeypatch.setattr(forecast, "fetch", response)
    d = date(2030, 1, 2)
    assert forecast.forecast("Haifa", d, 9)["score"] == 4
    assert forecast.forecast("Haifa", d, 20)["rain"] == 65
    assert forecast.forecast("Haifa", d, 20)["score"] == 1
    assert forecast.forecast("Haifa", d, 14) is None
    assert forecast.forecast("Haifa", date(2030, 2, 2), 9) is None
    monkeypatch.setattr(forecast, "fetch", lambda *a, **kw: {})
    assert forecast.forecast("unknown", d, 9) is None


def test_category_consensus_does_not_guess_subtype():
    import numpy as np

    from backend.vision import predict_label

    assert predict_label(np.array([0.49, 0.05, 0.21, 0, 0, 0, 0.25, 0, 0, 0])) == {
        "category": "Top",
        "score": 0.95,
    }
    assert predict_label(np.array([0, 0, 0, 0, 0, 0.45, 0, 0.35, 0.06, 0.14])) == {
        "category": "Footwear",
        "score": 0.94,
    }
    assert not predict_label(np.array([0.48, 0.35, 0.17, 0, 0, 0, 0, 0, 0, 0]))
    assert predict_label(np.array([0, 0.8, 0.2, 0, 0, 0, 0, 0, 0, 0]))["kind"] == "Trousers"
