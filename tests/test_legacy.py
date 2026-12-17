"""Compatibility contract recorded against the original Python CLI classes."""

from unittest.mock import Mock, patch

from models import ClothingItem
from wardrobe_manager import Wardrobe
from weather_service import WeatherService


def test_legacy_volume_rules():
    for name, category, volume in [
        ("coat", "Top", 4),
        ("Heavy pants", "Bottom", 4),
        ("shirt", "top", 1),
        ("jeans", "bottom", 2),
    ]:
        assert ClothingItem(name, category, "blue", 3, 2).volume == volume
    assert ClothingItem("coat", "Top", "blue", 3, 2, volume=3).volume == 3


def test_json_roundtrip_feedback_analytics_and_removal(tmp_path):
    path = tmp_path / "sample.json"
    wardrobe = Wardrobe(path)
    assert not wardrobe.items
    first = ClothingItem("tee", "top", "white", 2, 3, usage_count=4)
    second = ClothingItem("button down", "Top", "blue", 2, 3)
    pants = ClothingItem("jeans", "bottom", "blue", 2, 3)
    for piece in [first, second, pants]:
        wardrobe.add_item(piece)
    assert wardrobe.suggest_outfit(2, 3) == (first, pants)
    assert wardrobe.suggest_outfit(4, 3) is None
    assert wardrobe.suggest_outfit(2, 2) is None
    wardrobe.update_preference(first, False)
    wardrobe.update_preference(second, True)
    assert wardrobe.suggest_outfit(2, 3) == (second, pants)
    restored = Wardrobe(path)
    assert [piece.preference_score for piece in restored.items] == [9, 12, 10]
    assert restored.items[0].usage_count == 4
    assert "button down" in restored.get_wardrobe_analytics()
    assert restored.remove_item("Jeans")
    assert not restored.remove_item("missing")
    assert len(Wardrobe(path).items) == 2


def test_packing_reuses_smallest_compatible_pair(tmp_path):
    wardrobe = Wardrobe(tmp_path / "sample.json")
    wardrobe.items = [
        ClothingItem("Coat", "top", "blue", 2, 2),
        ClothingItem("Tee", "top", "red", 2, 2),
        ClothingItem("Jeans", "bottom", "navy", 2, 2),
    ]
    packed, schedule, saved, volume = wardrobe.plan_packing_list([2, 2], 2, 3)
    assert {p.name for p in packed} == {"Jeans", "Tee"}
    assert schedule == ["Day 1: Tee + Jeans", "Day 2: Tee + Jeans"]
    assert (saved, volume) == (50, 3)


def test_weather_score_boundaries_and_forecast_contract():
    temperatures = [9.5, 10, 18, 25, 30]
    response = Mock(status_code=200)
    response.json.return_value = {
        "list": [{"main": {"temp": t}} for t in temperatures for _ in range(8)]
    }
    with patch("weather_service.requests.get", return_value=response):
        service = WeatherService("test-only")
        assert service.get_forecast_scores("Test City", 5) == [1, 2, 3, 4, 5]
        assert service.get_weather_score("Test City") == 1
