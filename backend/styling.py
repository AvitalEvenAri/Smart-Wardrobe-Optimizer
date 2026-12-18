"""Rank complete bases and optional layers. No external models or personal images."""

from collections import defaultdict
from datetime import date
from uuid import NAMESPACE_URL, uuid5

from backend.personal import tone

DRESS = {"casual": 2, "work": 4, "evening": 5, "sport": 1}
BASE = {"Top", "Bottom", "Dress"}
NEUTRAL = {
    "black",
    "white",
    "grey",
    "gray",
    "cream",
    "beige",
    "navy",
    "brown",
    "שחור",
    "לבן",
    "אפור",
    "שמנת",
    "בז׳",
    "חום",
    "כחול כהה",
}
COLORS = {
    "כחול": "blue",
    "אדום": "red",
    "ורוד": "pink",
    "ירוק": "green",
    "סגול": "purple",
    "כתום": "orange",
    "צהוב": "yellow",
    "תכלת": "blue",
}
PAIRS = [
    {"blue", "orange"},
    {"blue", "yellow"},
    {"red", "pink"},
    {"green", "pink"},
    {"blue", "green"},
    {"purple", "yellow"},
]


def identity(ids):
    return uuid5(NAMESPACE_URL, "forma/look/" + "/".join(sorted(map(str, ids))))


def complete(pieces):
    cats = [p.category for p in pieces]
    return len(cats) == len(set(cats)) and (set(cats) & BASE in ({"Dress"}, {"Top", "Bottom"}))


def palette(pieces):
    colors = [p.color.strip().casefold() for p in pieces]
    colors = [c for c in colors if c]
    vivid = {COLORS.get(c, c) for c in colors if c not in NEUTRAL}
    if len(colors) < 2:
        return 0
    if len(vivid) < 2 or vivid in PAIRS:
        return 4
    return -2 if len(vivid) > 2 else 0


def rank(items, context, ratings, history, today: date, preferred=(), learned=None, *, limit=12):
    """Bound search to 48 promising partial looks per silhouette, respecting pins."""
    groups = defaultdict(list)
    for i in items:
        if i.status == "available":
            groups[i.category].append(i)
    pins = {p.category: p for p in items if p.id in context.locked and p.status == "available"}
    if len(pins) != len(context.locked):
        return []
    recent = {}
    for event in history:
        if 0 <= (today - event.day).days <= 7:
            for id in event.pieces:
                recent[id] = max(recent.get(id, 0), 8 - (today - event.day).days)
    warmth = max(1, min(5, context.weather + context.comfort))
    target = DRESS[context.occasion]

    def affinity(p):
        bonus = 3 if tone(p) in preferred else 0
        if learned:
            colors, tags = learned
            bonus += max(-3, min(3, colors[tone(p)] + tags[p.style_tag.strip().casefold()]))
        return bonus

    def piece_score(p):
        score = min(4, max(-4, p.preference_score - 10)) + 3 * p.favorite
        score -= 4 * abs(p.weather - warmth) if p.weather else 3
        score -= 3 * abs(p.formal_level - target) if p.formal_level else 2
        score += affinity(p)
        score -= recent.get(p.id, 0) * 0.55
        if p.category == "Activewear":
            score += 6 if context.occasion == "sport" else -5
        return score

    def evaluate(parts):
        key = identity([p.id for p in parts])
        color = palette(parts)
        vote = ratings.get(key)
        score = sum(piece_score(p) for p in parts) / len(parts) + color
        reasons = []
        if any(tone(p) in preferred for p in parts):
            reasons.append("palette")
        if learned and any(affinity(p) > (3 if tone(p) in preferred else 0) for p in parts):
            reasons.append("learned")
        tags = [p.style_tag.strip().casefold() for p in parts if p.style_tag.strip()]
        if len(tags) > 1 and len(set(tags)) == 1:
            score += 3
            reasons.append("style")
        if color > 0:
            reasons.append("colors")
        if any(p.favorite for p in parts):
            reasons.append("favorite")
        if all(p.weather and abs(p.weather - warmth) <= 1 for p in parts):
            reasons.append("weather")
        elif any(p.weather and abs(p.weather - warmth) >= 2 for p in parts):
            reasons.append("weatherGap")
        if all(p.formal_level and abs(p.formal_level - target) <= 1 for p in parts):
            reasons.append("occasion")
        if any(p.weather is None or p.formal_level is None for p in parts):
            reasons.append("partial")
        if vote:
            score += vote.rating * 15 + 2 * vote.saved
            if vote.rating > 0:
                reasons.append("liked")
        if context.style == "minimal":
            score += color
        if context.style == "fresh":
            score -= sum(recent.get(p.id, 0) for p in parts)
        return score, {"id": key, "pieces": [p.id for p in parts], "reasons": reasons}

    results = []
    for base in [("Top", "Bottom"), ("Dress",)]:
        if not (pins.keys() & BASE).issubset(base):
            continue
        slots = list(base)
        for c in ("Footwear", "Outerwear", "Bag", "Accessory", "Activewear", "Swimwear", "Other"):
            if (
                c in pins
                or groups[c]
                and (
                    c == "Footwear"
                    or c == "Outerwear"
                    and warmth <= 2
                    or c == "Activewear"
                    and context.occasion == "sport"
                    or c in ("Bag", "Accessory")
                    and context.style != "minimal"
                )
            ):
                slots.append(c)
        candidates = [[]]
        for c in slots:
            pool = (
                [pins[c]] if c in pins else sorted(groups[c], key=piece_score, reverse=True)[:limit]
            )
            expanded = [parts + [p] for parts in candidates for p in pool]
            candidates = sorted(expanded, key=lambda ps: evaluate(ps)[0], reverse=True)[:48]
        results.extend(evaluate(parts) for parts in candidates)
    return [look for _, look in sorted(results, key=lambda e: e[0], reverse=True)[:limit]]
