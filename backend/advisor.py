"""Private, rule-based styling requests and hypothetical purchase comparisons."""

import re
from datetime import timedelta
from itertools import chain, islice, product

from backend.inspiration import norm
from backend.personal import ALIASES, tone
from backend.styling import palette

INTENTS = {
    "occasion": {
        "work": "work office meeting interview עבודה לעבודה למשרד משרד פגישה לפגישה ראיון לראיון",
        "sport": "sport gym workout running ספורט לספורט אימון לאימון ריצה לריצה",
        "evening": "date dinner evening wedding party formal elegant דייט לדייט ערב בערב לערב חתונה לחתונה מסיבה למסיבה אלגנטי אלגנטית",
        "casual": "casual relaxed weekend brunch picnic יומיומי יומיומית קזואל חופשי רגוע פיקניק",
    },
    "style": {
        "minimal": "minimal minimalist simple understated מינימליסטי מינימליסטית פשוט נקי",
        "fresh": "fresh different מגוון חדש שונה",
        "balanced": "balanced מאוזן",
    },
    "weather": {
        1: "freezing snow קפוא שלג",
        2: "cold chilly cool קר קריר",
        3: "mild נעים",
        4: "warm חמים",
        5: "hot heat חם שרב",
    },
}
GARMENTS = {
    "skirt": ("Bottom", "skirt skirts חצאית חצאיות"),
    "trousers": ("Bottom", "trousers pants jeans מכנסיים מכנסי גינס"),
    "top": ("Top", "shirt top blouse sweater tshirt חולצה חולצת סריג סוודר"),
    "dress": ("Dress", "dress שמלה שמלת"),
    "footwear": ("Footwear", "shoes sneakers boots sandals נעליים נעלי סנדלים מגפיים"),
    "outerwear": ("Outerwear", "coat jacket blazer מעיל בלייזר זקט"),
    "bag": ("Bag", "bag purse תיק"),
}


def tokens(s):
    return re.findall(r"[a-z0-9א-ת]+", s.casefold().replace("'", "").replace("׳", ""))


def variants(words):
    values = set(words)
    for word in words:
        if word.startswith("ה"):
            values.add(word[1:])
    return values


def interpret(message, context, closet, today):
    words = tokens(message)
    terms = variants(words)
    if "לא" in terms and "לא מתאמץ" not in message:
        return dict(issue="clarify")
    if terms.intersection("without exclude except avoid no not בלי ללא חוץ".split()):
        return dict(issue="clarify")
    patch = {}
    for axis, choices in INTENTS.items():
        hits = [k for k, v in choices.items() if terms.intersection(v.split())]
        if len(hits) > 1:
            return dict(issue="clarify")
        if hits:
            patch[axis] = hits[0]
    if "warmer" in terms or "יותר חם" in message:
        patch["comfort"] = -1
        patch.pop("weather", None)
    if "lighter" in terms or "יותר קליל" in message:
        patch["comfort"] = 1
    for n, labels in enumerate(("today tonight היום הלילה", "tomorrow מחר", "מחרתיים")):
        if terms.intersection(labels.split()):
            if "target" in patch:
                return dict(issue="clarify")
            patch["target"] = today + timedelta(days=n)
    if "tonight" in terms:
        patch.setdefault("occasion", "evening")
    if "לא מתאמץ" in message or "effortless" in terms:
        patch.setdefault("style", "minimal")
    more = bool(terms.intersection("another next alternative more אחר אחרת עוד הבא חלופה".split()))
    clear = bool(terms.intersection("unlock unpin שחרור שחררי לשחרר".split()))
    if clear:
        patch["locked"] = []
    # An explicit name takes precedence over a generic word such as "top".
    phrase = " " + " ".join(words) + " "
    named = [i for i in closet if tokens(i.name) and " " + " ".join(tokens(i.name)) + " " in phrase]
    if any(terms.intersection(labels.split()) for _, labels in GARMENTS.values()):
        named = [i for i in named if len(tokens(i.name)) > 1]
    garment = [k for k, (_, labels) in GARMENTS.items() if terms.intersection(labels.split())]
    if len(garment) > 1:
        return dict(issue="clarify")
    colors = {ALIASES.get(s, s) for s in terms if s in ALIASES or s in ALIASES.values()}
    for word in terms:
        if word.endswith("ה") and word[:-1] in ALIASES:
            colors.add(ALIASES[word[:-1]])
    if "כחול כהה" in message or "כחולה כהה" in message:
        colors.discard("blue")
        colors.add("navy")
    if len(colors) > 1:
        return dict(issue="clarify")
    if named or garment or colors:
        pool = named or list(closet)
        if garment:
            kind = garment[0]
            category, labels = GARMENTS[kind]
            pool = [i for i in pool if i.category == category]
            if category == "Bottom":
                pool = [
                    i
                    for i in pool
                    if variants(tokens(i.name + " " + i.subcategory)).intersection(labels.split())
                ]
        if colors:
            pool = [i for i in pool if tone(i) in colors]
        choices = [i.id for i in pool if i.status == "available"]
        if not choices:
            return dict(issue="unavailable" if pool else "missing")
        patch["locked"] = choices[:1]
        if len(choices) > 1:
            return dict(
                issue="choose", choices=choices[:20], context=context.model_copy(update=patch)
            )
    if (
        not patch
        and not more
        and not terms.intersection("outfit wear suggest לוק ללבוש סטיילינג".split())
    ):
        return dict(issue="clarify")
    return dict(context=context.model_copy(update=patch), another=more)


def purchase(candidate, closet):
    """Count distinct complete bases, not permutations of optional accessories."""
    peers = [i for i in closet if i.category == candidate.category and tone(i) == tone(candidate)]
    peers.sort(
        key=lambda i: (
            not bool(candidate.subcategory and norm(i.subcategory) == norm(candidate.subcategory)),
            i.status != "available",
        )
    )

    def group(category):
        return [i for i in closet if i.category == category and i.status == "available"]

    tops, bottoms = group("Top"), group("Bottom")
    if candidate.category == "Top":
        bases = product(bottoms)
    elif candidate.category == "Bottom":
        bases = product(tops)
    elif candidate.category == "Dress":
        bases = chain(product(group("Footwear")), product(group("Outerwear")))
    else:
        bases = chain(product(group("Dress")), product(tops, bottoms))
    total = passed = partial = 0
    examples = []
    limit = 5000
    for parts in islice(bases, limit):
        total += 1
        look = (candidate, *parts)
        if any(
            max(values) - min(values) > 1
            for field in ("weather", "formal_level")
            if (values := [getattr(i, field) for i in look if getattr(i, field)])
        ):
            continue
        if palette(look) < 0:
            continue
        passed += 1
        uncertain = any(not i.weather or not i.formal_level or not i.color for i in look)
        partial += uncertain
        examples.append((uncertain, -palette(look), [i.id for i in parts]))
    return dict(
        checked=total,
        compatible=passed,
        partial=partial,
        limited=next(bases, None) is not None,
        score=round(100 * passed / total) if total else None,
        supported=round(100 * (passed - partial) / total) if total else None,
        missing_partner={"Top": "Bottom", "Bottom": "Top", "Dress": "layers"}.get(
            candidate.category, "base"
        )
        if not total
        else None,
        similar=[i.id for i in peers[:5]],
        examples=[e[2] for e in sorted(examples)[:4]],
    )
