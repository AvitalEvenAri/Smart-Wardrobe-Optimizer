import json
import logging
from itertools import product
from unittest.mock import Mock

import pytest
import requests

from main import run
from models import ClothingItem
from storage import JsonStorage, StorageError
from wardrobe_manager import Wardrobe
from weather_service import WeatherService


@pytest.fixture
def wardrobe(tmp_path):
    wardrobe = Wardrobe(tmp_path / "wardrobe.json")
    for args in [
        ("Coat", "Top", "gray", 1),
        ("Denim", "Bottom", "blue", 1),
        ("Hoodie", "Top", "blue", 2),
        ("Hoodie", "Top", "red", 2),
        ("Pants", "Bottom", "black", 2),
    ]:
        wardrobe.add_item(ClothingItem(*args, 2))
    return wardrobe


def test_126_legacy_scenarios_cover_as_many_days_as_possible(wardrobe):
    before = wardrobe.storage_file.read_bytes()
    for duration in range(1, 4):
        for scores in product([1, 2], repeat=duration):
            for capacity in range(1, 10):
                packed, plan, savings, volume = wardrobe.plan_packing_list(scores, 2, capacity)
                # Independent exhaustive reference: buy neither, one or both pairs.
                best = max(
                    cover
                    for cost, cover in [
                        (0, 0),
                        (6, scores.count(1)),
                        (3, scores.count(2)),
                        (9, duration),
                    ]
                    if cost <= capacity
                )
                assert len(plan) == duration
                assert sum(" + " in d for d in plan) == best
                assert len(packed) % 2 == 0
                assert sum(i.volume for i in packed) == volume <= capacity
                assert 0 <= savings < 100
                if not best:
                    assert (packed, savings) == ([], 0)
    assert not any(i.usage_count for i in wardrobe.items)
    assert wardrobe.storage_file.read_bytes() == before
    assert wardrobe.plan_packing_list([2, 3], 2, 3)[2] == 0


@pytest.mark.parametrize("bad", [b"[", b"{}", b"[{}]", b"null", b"[1]", b"\xff"])
def test_invalid_data_cannot_be_overwritten(tmp_path, bad):
    path = tmp_path / "wardrobe.json"
    path.write_bytes(bad)
    store = JsonStorage(path)
    with pytest.raises(StorageError):
        store.load()
    with pytest.raises(StorageError):
        store.save([])
    assert path.read_bytes() == bad


def test_changed_or_failed_save_preserves_disk_and_memory(wardrobe, monkeypatch):
    stale = Wardrobe(wardrobe.storage_file)
    assert wardrobe.remove_by_id(wardrobe.items[0].id)
    before = wardrobe.storage_file.read_bytes()
    with pytest.raises(StorageError):
        stale.save_to_file()
    monkeypatch.setattr("storage.os.replace", Mock(side_effect=OSError))
    with pytest.raises(StorageError):
        wardrobe.rate_outfit(wardrobe.items[:2], True)
    assert all(i.preference_score == 10 for i in wardrobe.items)
    assert wardrobe.storage_file.read_bytes() == before
    assert list(wardrobe.storage_file.parent.iterdir()) == [wardrobe.storage_file]


def test_default_legacy_seed_stays_read_only_and_duplicates_survive(tmp_path, monkeypatch):
    path = tmp_path / "legacy.json"
    local = tmp_path / "local.json"
    row = dict(name="חולצה", category="top", color="כחול", weather=3, formal_level=2)
    original = json.dumps([row, row]).encode()
    path.write_bytes(original)
    monkeypatch.setattr("storage.LOCAL_FILE", local)
    monkeypatch.setattr("storage.LEGACY_FILE", path)
    w = Wardrobe()
    ids = [i.id for i in w.items]
    assert ids[0] != ids[1] and ids == [i.id for i in Wardrobe().items]
    assert not w.remove_item("חולצה")
    assert not local.exists()
    w.remove_by_id(ids[0])
    assert [i.id for i in Wardrobe().items] == ids[1:]
    assert path.read_bytes() == original


def test_offline_cli_duplicate_selection_and_optional_feedback(wardrobe, monkeypatch, capsys):
    get = Mock(side_effect=AssertionError("No network expected"))
    monkeypatch.setattr("weather_service.requests.get", get)
    answers = iter(
        [
            "3",
            "4",
            "HOODIE",
            "2",
            "2",
            "Test",
            "2",
            "2",
            "maybe",
            "",
            "5",
            "Test",
            "1",
            "2",
            "3",
            "2",
            "6",
            "7",
        ]
    )
    monkeypatch.setattr("builtins.input", lambda _: next(answers))
    run(wardrobe, WeatherService(None))
    text = capsys.readouterr().out
    assert "Manual estimates" in text and "Suggested Outfit" in text
    assert "Wardrobe Analytics" in text
    assert [i.color for i in wardrobe.matching_names("hoodie")] == ["blue"]
    assert all(i.preference_score == 10 for i in wardrobe.items)
    get.assert_not_called()


def test_paired_feedback_writes_once(wardrobe, monkeypatch):
    spy = Mock(wraps=wardrobe.storage.save)
    monkeypatch.setattr(wardrobe.storage, "save", spy)
    wardrobe.rate_outfit(wardrobe.suggest_outfit(2, 2), True)
    spy.assert_called_once()
    assert [i.preference_score for i in Wardrobe(wardrobe.storage_file).items] == [
        10,
        10,
        12,
        10,
        12,
    ]


@pytest.mark.parametrize("status", [301, 401, 404, 429, 500, None])
def test_weather_transport_and_secret_redaction(monkeypatch, caplog, capsys, status):
    marker = "synthetic-key-for-test"

    def failed_get(url, params, timeout, allow_redirects):
        assert url == "https://api.openweathermap.org/data/2.5/forecast"
        assert params == dict(q="London", appid=marker, units="metric")
        assert timeout[0] > 0 and timeout[1] > 0 and allow_redirects is False
        logging.getLogger("urllib3.connectionpool").debug("GET ?appid=%s", marker)
        if status is None:
            raise requests.Timeout(f"GET ?appid={marker}")
        return Mock(status_code=status)

    monkeypatch.setattr("weather_service.requests.get", failed_get)
    with caplog.at_level(logging.DEBUG):
        assert WeatherService(marker).get_weather_score("London") is None
    assert marker not in str(capsys.readouterr()) + caplog.text


@pytest.mark.parametrize(
    "payload",
    [
        {},
        None,
        {"list": []},
        {"list": [{"main": {"temp": 20}}]},
        {"list": [{"main": {"temp": float("nan")}}] * 40},
    ],
)
def test_malformed_and_incomplete_forecast(monkeypatch, payload):
    response = Mock(status_code=200)
    response.json.return_value = payload
    monkeypatch.setattr("weather_service.requests.get", Mock(return_value=response))
    assert WeatherService("test-only").get_forecast_scores("test", 5) is None


def test_preflight_preserves_ids_and_history_without_writing(tmp_path):
    from backend.preflight import check, legacy_row

    path = tmp_path / "legacy.json"
    original = json.dumps(
        [
            dict(
                name="Coat",
                category="TOP",
                color="grey",
                weather=1,
                formal_level=3,
                volume=7,
                usage_count=19,
                preference_score=-1,
            )
        ]
        * 2
    )
    path.write_text(original)
    assert check(path) == dict(
        items=2, unique_ids=2, duplicate_name_groups=1, rows_with_legacy_usage=2
    )
    row = legacy_row(Wardrobe(path).items[0])
    assert row["volume"] == 7 and row["legacy_usage_count"] == 19 and row["preference_score"] == -1
    assert "usage_count" not in row
    assert path.read_text() == original
