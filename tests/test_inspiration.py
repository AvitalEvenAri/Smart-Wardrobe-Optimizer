from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from backend.inspiration import Bookmark, Reference, search


def garment(color="", status="available", category="Top"):
    return SimpleNamespace(
        id=uuid4(),
        status=status,
        category=category,
        color=color,
        secondary_color="",
        pattern="",
        style_tag="",
        subcategory="",
    )


def test_cross_language_evidence_and_gaps():
    a, b, c = garment("כחול כהה"), garment("red"), garment()
    ref = Reference(
        pieces=[dict(category="Top", color="navy", pattern="stripes"), dict(category="Bag")]
    )
    rows = search(ref, [b, c, a, garment("navy", "laundry"), garment(category="Dress")], None)
    assert rows[0]["unavailable"] == 1 and rows[1] == dict(unavailable=0, options=[])
    first, second, last = rows[0]["options"]
    assert first["id"] == a.id and first["score"] == 67 and first["unknown"] == ["pattern"]
    assert second["score"] == 0 and last["score"] is None


def test_category_alone_is_not_visual_evidence():
    rows = search(Reference(pieces=[dict(category="Top")]), [garment()], None)
    assert rows[0]["options"][0]["score"] is None


def test_silhouette_overlap():
    left = "10" * 32
    a, b = garment(), garment()
    ref = Reference(pieces=[dict(category="Top", outline=left)])
    rows = search(ref, [b, a], lambda ids: {a.id: left, b.id: "01" * 32})
    assert [m["score"] for m in rows[0]["options"]] == [100, 0]


def test_reject_photo_and_overlapping_slots():
    with pytest.raises(ValidationError):
        Bookmark(title="x", pieces=[dict(category="Top", photo="opaque")])
    for cat in ("Top", "Dress"):
        with pytest.raises(ValidationError):
            Reference(pieces=[dict(category="Top"), dict(category=cat)])


def test_learning_is_opt_in_and_counts_a_color_once_per_reference():
    from backend.personal import learn

    ref = Bookmark(
        title="a",
        pieces=[dict(category="Top", color="navy"), dict(category="Bottom", color="navy")],
        style_tag="sporty",
    )
    assert not any(learn([], [], [ref.model_dump()]))
    ref.influence = True
    assert learn([], [], [ref.model_dump()]) == ({"navy": 1}, {"sporty": 1})
