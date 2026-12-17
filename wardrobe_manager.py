"""Compatibility facade for callers of the original CLI module."""

from operator import attrgetter

from outfits import pack, recommend
from storage import JsonStorage


class Wardrobe:
    def __init__(self, storage_file=None):
        self.storage = JsonStorage(storage_file)
        self.storage_file = self.storage.path
        self.load_from_file()

    def load_from_file(self):
        self.items = self.storage.load()

    def save_to_file(self):
        self.storage.save(self.items)

    def add_item(self, item):
        new_items = [*self.items, item]
        self.storage.save(new_items)
        self.items = new_items

    def suggest_outfit(self, weather_score, formal_level):
        return recommend(self.items, weather_score, formal_level)

    def update_preference(self, item, liked):
        self.rate_outfit([item], liked)

    def rate_outfit(self, selected, liked):
        selected = list(selected)
        if type(liked) is not bool or any(i not in self.items for i in selected):
            raise ValueError("Invalid feedback.")
        delta = 2 if liked else -1
        for item in selected:
            item.preference_score += delta
        try:
            self.save_to_file()
        except Exception:
            # Restore the same object references held by the caller on a failed save.
            for item in selected:
                item.preference_score -= delta
            raise

    def get_wardrobe_analytics(self):
        if not self.items:
            return "Wardrobe is empty."
        most_worn = sorted(self.items, key=attrgetter("usage_count"), reverse=True)[:3]
        never_worn = [i.name for i in self.items if i.usage_count == 0]
        analytics = "\n--- Wardrobe Analytics ---"
        analytics += "\nMost worn items:\n" + "\n".join(f"- {i}" for i in most_worn)
        if never_worn:
            analytics += "\n\nItems you never wore (maybe donate these?):\n- " + ", ".join(
                never_worn
            )
        return analytics

    def matching_names(self, name):
        return [i for i in self.items if i.name.strip().casefold() == name.strip().casefold()]

    def remove_item(self, item_name):
        """Preserve the name-based API only for unambiguous matches."""
        matches = self.matching_names(item_name)
        return len(matches) == 1 and self.remove_by_id(matches[0].id)

    def remove_by_id(self, item_id):
        kept = [i for i in self.items if i.id != item_id]
        if len(kept) == len(self.items):
            return False
        self.storage.save(kept)
        self.items = kept
        return True

    def plan_packing_list(self, daily_weather_scores, formal_level, max_volume=10):
        return pack(self.items, daily_weather_scores, formal_level, max_volume)
