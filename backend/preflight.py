"""Read-only legacy migration check. Never opens a database connection."""

import argparse
from collections import Counter
from dataclasses import asdict
from uuid import UUID

from models import ClothingItem
from storage import JsonStorage, StorageError


def legacy_row(item: ClothingItem) -> dict:
    row = asdict(item)
    row["id"] = UUID(item.id)
    row["legacy_usage_count"] = row.pop("usage_count")
    for key in ("volume", "legacy_usage_count", "preference_score"):
        if not -(2**31) <= row[key] < 2**31:
            raise StorageError("One or more counters exceed the PostgreSQL integer range.")
    return row


def check(path=None):
    rows = [legacy_row(i) for i in JsonStorage(path).load()]
    names = Counter(row["name"].strip().casefold() for row in rows)
    return {
        "items": len(rows),
        "unique_ids": len({row["id"] for row in rows}),
        "duplicate_name_groups": sum(count > 1 for count in names.values()),
        "rows_with_legacy_usage": sum(row["legacy_usage_count"] > 0 for row in rows),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", help="Defaults to the current CLI wardrobe")
    args = parser.parse_args()
    try:
        if args.path:
            from pathlib import Path

            if not Path(args.path).is_file():
                raise StorageError("Input file not found.")
        print(check(args.path))
    except StorageError as exc:
        raise SystemExit(str(exc)) from None
