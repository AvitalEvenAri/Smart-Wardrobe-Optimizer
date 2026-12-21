"""Compare approved garment descriptions to the owner's current wardrobe."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.personal import ALIASES

Text = Annotated[str, Field(max_length=80, pattern=r"^[^\x00]*$")]


class Target(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    category: Literal[
        "Top",
        "Bottom",
        "Dress",
        "Footwear",
        "Outerwear",
        "Accessory",
        "Bag",
        "Activewear",
        "Swimwear",
        "Other",
    ]
    color: Text = ""
    secondary_color: Text = ""
    pattern: Text = ""
    subcategory: Text = ""
    outline: str | None = Field(default=None, pattern=r"^[01]{64}$")


class Reference(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    style_tag: Text = ""
    pieces: list[Target] = Field(min_length=1, max_length=8)

    @model_validator(mode="after")
    def compatible(self):
        cats = {p.category for p in self.pieces}
        if len(cats) != len(self.pieces) or ("Dress" in cats and cats & {"Top", "Bottom"}):
            raise ValueError("One garment per slot")
        return self


class Bookmark(Reference):
    influence: bool = False
    title: Text = Field(min_length=1)


WORDS = {
    **ALIASES,
    "כתום": "orange",
    "טורקיז": "teal",
    "פסים": "stripes",
    "striped": "stripes",
    "מכנסיים": "trousers",
    "מגפון": "ankle boot",
    "שמלה": "dress",
    "חולצה": "shirt",
    "טי שירט": "t-shirt",
    "סוודר": "pullover",
    "נעל ספורט": "sneaker",
    "תיק": "bag",
    "סנדל": "sandal",
    "מעיל": "coat",
    "מינימליסטי": "minimal",
    "אלגנטי": "elegant",
    "ספורטיבי": "sporty",
    "יומיומי": "casual",
}


def norm(value):
    v = value.strip().casefold()
    return WORDS.get(v, v)


def match(piece, item, style, shape=None):
    """Unknowns do not count as evidence. Category is a gate, never a free score."""
    tests = []
    for key, expected, actual, weight in [
        ("color", piece.color, item.color, 4),
        ("secondary_color", piece.secondary_color, item.secondary_color, 1),
        ("pattern", piece.pattern, item.pattern, 2),
        ("subcategory", piece.subcategory, item.subcategory, 2),
        ("style_tag", style, item.style_tag, 1),
    ]:
        if expected:
            tests.append(
                (key, weight, None if not actual else float(norm(expected) == norm(actual)))
            )
    if piece.outline:
        score = None
        if shape:
            both = sum(x == y == "1" for x, y in zip(piece.outline, shape, strict=True))
            union = sum("1" in pair for pair in zip(piece.outline, shape, strict=True))
            score = both / union if union else None
        tests.append(("outline", 3, score))
    known = [t for t in tests if t[2] is not None]
    return dict(
        id=item.id,
        score=round(100 * sum(w * v for _, w, v in known) / sum(w for _, w, _ in tests))
        if known
        else None,
        matched=[k for k, _, v in known if v >= 0.75],
        different=[k for k, _, v in known if v < 0.75],
        unknown=[k for k, _, v in tests if v is None],
    )


def search(reference, items, load_shapes):
    rows = []
    for target in reference.pieces:
        pool = [i for i in items if i.category == target.category]
        available = [i for i in pool if i.status == "available"]

        def order(m):
            return -(m["score"] if m["score"] is not None else -1)

        shortlist = sorted(available, key=lambda i: order(match(target, i, reference.style_tag)))[
            :12
        ]
        shapes = load_shapes([i.id for i in shortlist]) if target.outline and shortlist else {}
        matches = [match(target, i, reference.style_tag, shapes.get(i.id)) for i in shortlist]
        rows.append(
            dict(unavailable=len(pool) - len(available), options=sorted(matches, key=order)[:5])
        )
    return rows
