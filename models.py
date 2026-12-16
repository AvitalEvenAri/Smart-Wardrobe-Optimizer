"""Shared, persistence-independent clothing rules for the legacy categories."""

from dataclasses import dataclass, field
from uuid import UUID, uuid4


def rating(value: int) -> int:
    if type(value) is not int or not 1 <= value <= 5:
        raise ValueError("Expected an integer from 1 to 5.")
    return value


@dataclass(eq=False, repr=False)
class ClothingItem:
    name: str
    category: str
    color: str
    weather: int
    formal_level: int
    usage_count: int = 0
    volume: int | None = None
    preference_score: int = 10
    id: str = field(default_factory=lambda: str(uuid4()))

    def __post_init__(self):
        if not all(
            isinstance(s, str) and s.strip() and "\x00" not in s
            for s in (self.name, self.color, self.category)
        ):
            raise ValueError("Name, color and category are required.")
        self.category = self.category.strip().capitalize()
        if self.category not in ("Top", "Bottom"):
            raise ValueError("Choose Top or Bottom.")
        rating(self.weather)
        rating(self.formal_level)
        if self.volume is None:
            heavy = any(word in self.name.lower() for word in ("coat", "heavy"))
            self.volume = 4 if heavy else (1 if self.category == "Top" else 2)
        if any(type(n) is not int for n in (self.usage_count, self.volume, self.preference_score)):
            raise ValueError("Counters, volume and score must be integers.")
        if self.usage_count < 0 or self.volume < 1:
            raise ValueError("Invalid count or volume.")
        if not isinstance(self.id, str):
            raise ValueError("Invalid item identifier.")
        self.id = str(UUID(self.id))

    def __repr__(self):
        return (
            f"{self.category:<8} | {self.name:<15} ({self.color:<8}) | "
            f"Vol: {self.volume} | Worn: {self.usage_count:<3} | Score: {self.preference_score}"
        )
