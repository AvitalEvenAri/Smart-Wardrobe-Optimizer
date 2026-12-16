"""Pure selection rules, shared by the CLI and server."""

from itertools import combinations
from operator import attrgetter

from models import rating


def candidates(items, weather_score, formal_level):
    rating(weather_score)
    rating(formal_level)
    matching = [i for i in items if i.weather == weather_score and i.formal_level == formal_level]
    return (
        [i for i in matching if i.category == "Top"],
        [i for i in matching if i.category == "Bottom"],
    )


def recommend(items, weather_score, formal_level):
    tops, bottoms = candidates(items, weather_score, formal_level)
    if tops and bottoms:
        score = attrgetter("preference_score")
        return max(tops, key=score), max(bottoms, key=score)
    return None


def pack(items, daily_weather_scores, formal_level, max_volume=10):
    """Under exact matching, each weather band has one reusable smallest pair.

    There are only five bands. Compare at most 32 subsets to cover the most
    days, then minimize volume, with first occurrence as a stable tie breaker.
    """
    rating(formal_level)
    if type(max_volume) is not int or max_volume <= 0:
        raise ValueError("Suitcase capacity must be positive.")
    days = list(daily_weather_scores)
    pairs = {}
    for score in dict.fromkeys(days):
        tops, bottoms = candidates(items, score, formal_level)
        if tops and bottoms:
            size = attrgetter("volume")
            pairs[score] = min(tops, key=size), min(bottoms, key=size)

    costs = {s: top.volume + bottom.volume for s, (top, bottom) in pairs.items()}
    best = (0, 0)
    chosen = ()
    for count in range(1, len(pairs) + 1):
        for subset in combinations(pairs, count):
            volume = sum(costs[s] for s in subset)
            quality = (sum(days.count(s) for s in subset), -volume)
            if volume <= max_volume and quality > best:
                best, chosen = quality, subset

    packed = [item for s in chosen for item in pairs[s]]
    plan = []
    baseline = 0
    for day, score in enumerate(days, 1):
        if score in chosen:
            top, bottom = pairs[score]
            baseline += costs[score]
            message = f"{top.name} + {bottom.name}"
        elif score in pairs:
            message = "Suitcase full! Cannot fit a complete outfit."
        else:
            message = "No suitable items found"
        plan.append(f"Day {day}: {message}")

    volume = -best[1]
    savings = 100 * (baseline - volume) / baseline if baseline else 0
    return packed, plan, savings, volume
