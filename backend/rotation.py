"""Wardrobe analysis using complete bases, independent of optional accessories."""

from collections import Counter, defaultdict
from datetime import timedelta
from itertools import product

from backend.personal import tone
from backend.styling import BASE, DRESS, palette


def compatible(a, b):
    return all(
        not x or not y or abs(x - y) <= 1
        for x, y in [(a.weather, b.weather), (a.formal_level, b.formal_level)]
    )


def capsule(available, limit, preferred):
    """Explore several starting pairs, then grow by marginal outfit count."""
    priority = {
        i.id: (int(i.favorite) + int(tone(i) in preferred), i.preference_score) for i in available
    }
    by_id = {i.id: i for i in available}
    groups = defaultdict(list)
    for i in sorted(available, key=lambda i: priority[i.id], reverse=True):
        groups[i.category].append(i)
    # Keep quadratic work bounded even for bulk imports.
    pairs = [
        (a.id, b.id)
        for a, b in product(groups["Top"][:60], groups["Bottom"][:60])
        if compatible(a, b)
    ]
    degree = Counter(k for pair in pairs for k in pair)
    pairs.sort(
        key=lambda p: (
            sum(degree[k] for k in p),
            palette([by_id[k] for k in p]),
            sum(priority[k][0] for k in p),
        ),
        reverse=True,
    )
    dresses = [i.id for i in groups["Dress"][:limit]]
    neighbors = defaultdict(set)
    for a, b in pairs:
        neighbors[a].add(b)
        neighbors[b].add(a)

    def grow(seed):
        chosen = list(seed)
        while len(chosen) < limit:
            options = [k for k in [*neighbors, *dresses] if k not in chosen]
            if not options:
                break

            def gain(k):
                return (
                    1 if k in dresses else len(neighbors[k].intersection(chosen)),
                    degree[k],
                    priority[k],
                )

            best = max(options, key=gain)
            if not gain(best)[0]:
                break
            chosen.append(best)
        combos = [p for p in pairs if p[0] in chosen and p[1] in chosen] + [
            (k,) for k in dresses if k in chosen
        ]
        return dict(ids=chosen, looks=combos)

    return max(
        (grow(seed) for seed in [(), *pairs[:6]]),
        key=lambda result: (len(result["looks"]), sum(priority[k][0] for k in result["ids"])),
    )


def analyze_closet(items, history, plans, today, preferred, limit, occasion):
    live = [i for i in items if i.status == "available"]
    ready = [i for i in live if i.category in BASE]
    dirty = [i for i in items if i.status == "laundry"]

    def matches(i):
        return occasion == "all" or not i.formal_level or abs(i.formal_level - DRESS[occasion]) <= 1

    pool = [i for i in ready if matches(i)]
    chosen = capsule(pool, limit, preferred)
    chosen["limited"] = any(sum(i.category == cat for i in pool) > 60 for cat in ("Top", "Bottom"))
    chosen["partial"] = sum(
        i.id in chosen["ids"] and (not i.weather or not i.formal_level) for i in pool
    )
    # Count each planned event once for each needed garment, not as a wear.
    upcoming = Counter(
        k for p in plans if today <= p.day < today + timedelta(days=7) for k in p.pieces
    )
    others = {"Top": "Bottom", "Bottom": "Top"}
    # Aggregate categories by warmth and formality to avoid a full cross product.
    buckets = defaultdict(Counter)
    for i in ready:
        buckets[i.category][i.weather, i.formal_level] += 1

    def unlocked(i):
        if i.category == "Dress":
            return 1
        if i.category not in others:
            return 0
        return sum(
            count
            for (w, f), count in buckets[others[i.category]].items()
            if (not w or not i.weather or abs(w - i.weather) <= 1)
            and (not f or not i.formal_level or abs(f - i.formal_level) <= 1)
        )

    laundry = [dict(id=i.id, unlocks=unlocked(i), planned=upcoming[i.id]) for i in dirty]
    laundry.sort(key=lambda r: (r["planned"], r["unlocks"]), reverse=True)
    gaps = []
    for cat, partner in others.items():
        if any(i.category == cat for i in pool) and not any(i.category == partner for i in pool):
            owned = [i for i in items if i.category == partner and matches(i)]
            gaps.append(
                dict(
                    category=partner,
                    reason="laundry"
                    if any(i.status == "laundry" for i in owned)
                    else "unavailable"
                    if owned
                    else "missing",
                )
            )
    if not pool:
        gaps.append(dict(category="base", reason="empty"))
    elif not chosen["looks"] and not gaps:
        gaps.append(dict(category="base", reason="mismatch"))
    by_id = {i.id: i for i in items}
    colors, tags = Counter(), Counter()
    start = today - timedelta(days=today.weekday())
    week = set()
    partners = defaultdict(set)
    for event in history:
        if event.day > today:
            continue
        parts = [by_id[k] for k in event.pieces if k in by_id]
        if (today - event.day).days < 90:
            colors.update({tone(i) for i in parts if tone(i)})
            tags.update({i.style_tag.strip().casefold() for i in parts if i.style_tag.strip()})
        if event.day >= start:
            base = frozenset(i.id for i in parts if i.category in BASE)
            if {by_id[k].category for k in base} in ({"Dress"}, {"Top", "Bottom"}):
                week.add(base)
                if len(base) == 2:
                    for k in base:
                        partners[k].add(base)
    fresh = [ids for ids in chosen["looks"] if frozenset(ids) not in week]
    # Only suggest a remix that advances the current week, not an old journal entry.
    pairs = [ids for ids in fresh if len(ids) == 2]
    remix_pick = next((ids for ids in pairs if any(k in partners for k in ids)), None)
    if not remix_pick and not partners:
        remix_pick = next(
            (
                ids
                for ids in pairs
                if any(other != ids and set(ids).intersection(other) for other in pairs)
            ),
            None,
        )
    return dict(
        next_look=fresh[0] if fresh else None,
        remix_look=remix_pick,
        capsule=chosen,
        laundry=laundry,
        gaps=gaps,
        colors=colors.most_common(5),
        tags=tags.most_common(5),
        variety=len(week),
        remix=max(map(len, partners.values()), default=0),
    )
