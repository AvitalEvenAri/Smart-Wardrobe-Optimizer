"""Single-user JSON adapter. The original tracked file is a read-only seed."""

import json
import os
from dataclasses import asdict
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import NAMESPACE_URL, uuid5

from models import ClothingItem

ROOT = Path(__file__).resolve().parent
LOCAL_FILE = ROOT / ".local" / "wardrobe_data.json"
LEGACY_FILE = ROOT / "wardrobe_data.json"


class StorageError(Exception):
    """Safe message suitable for CLI display."""


def decode_items(raw: bytes) -> list[ClothingItem]:
    try:
        rows = json.loads(raw.decode("utf-8-sig"))
        if not isinstance(rows, list):
            raise ValueError
        items = []
        seen = set()
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                raise ValueError
            # Distinguish even byte-identical legacy rows. Keep IDs on subsequent saves.
            if "id" not in row:
                canonical = json.dumps(row, sort_keys=True)
                row["id"] = str(uuid5(NAMESPACE_URL, f"wardrobe/v1/{index}/{canonical}"))
            item = ClothingItem(**row)
            if item.id in seen:
                raise ValueError
            items.append(item)
            seen.add(item.id)
        return items
    except (TypeError, ValueError, RecursionError):
        raise StorageError("Invalid wardrobe data. Check the JSON before continuing.") from None


def read_optional(path: Path) -> bytes | None:
    try:
        return path.read_bytes()
    except FileNotFoundError:
        return None
    except OSError:
        raise StorageError("Cannot read the wardrobe file.") from None


class JsonStorage:
    def __init__(self, path=None):
        self.path = Path(path) if path is not None else LOCAL_FILE
        self.seed = LEGACY_FILE if path is None else None
        self._ready = False

    def load(self):
        self._ready = False
        self._original = read_optional(self.path)
        data = self._original
        if data is None and self.seed is not None:
            data = read_optional(self.seed)
        items = decode_items(data) if data is not None else []
        self._ready = True
        return items

    def save(self, items):
        if not self._ready:
            raise StorageError("Cannot save until a valid wardrobe is loaded.")
        raw = json.dumps([asdict(i) for i in items], ensure_ascii=False, indent=4).encode()
        decode_items(raw)
        tmp = None
        try:
            self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=self.path.parent, delete=False) as f:
                tmp = Path(f.name)
                f.write(raw)
                f.flush()
                os.fsync(f.fileno())
            if read_optional(self.path) != self._original:
                raise StorageError("Wardrobe changed on disk. Reload before saving.")
            os.replace(tmp, self.path)
            self._original = raw
        except OSError:
            raise StorageError("Could not save wardrobe. Original file preserved.") from None
        finally:
            if tmp:
                tmp.unlink(missing_ok=True)
