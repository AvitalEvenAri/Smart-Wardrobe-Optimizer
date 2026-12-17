import logging
import math

import requests


class _HideWeatherQuery(logging.Filter):
    def filter(self, record):
        # urllib3 may log the full query even when the caller handles the error.
        return "appid=" not in record.getMessage().lower()


logging.getLogger("urllib3.connectionpool").addFilter(_HideWeatherQuery())


class WeatherService:
    base_url = "https://api.openweathermap.org/data/2.5/forecast"

    def __init__(self, api_key):
        self.api_key = (api_key or "").strip()

    def get_forecast_scores(self, city_name, days=3):
        """Return one sample per 24 hours, or None for any incomplete forecast."""
        if not self.api_key or not city_name.strip() or type(days) is not int or not 1 <= days <= 5:
            return None
        params = {"q": city_name.strip(), "appid": self.api_key, "units": "metric"}
        try:
            response = requests.get(
                self.base_url, params=params, timeout=(3.05, 10), allow_redirects=False
            )
            if response.status_code != 200:
                return None
            points = response.json()["list"]
            if not isinstance(points, list) or len(points) < (days - 1) * 8 + 1:
                return None
            scores = []
            for point in points[: days * 8 : 8]:
                temp = point["main"]["temp"]
                if type(temp) not in (float, int) or not math.isfinite(temp):
                    return None
                scores.append(self._convert_to_score(temp))
            return scores
        except (requests.RequestException, ValueError, TypeError, KeyError, OverflowError):
            # HTTP exceptions and their URLs may contain appid. Never forward them.
            return None

    def get_weather_score(self, city_name):
        scores = self.get_forecast_scores(city_name, days=1)
        return scores[0] if scores else None

    @staticmethod
    def _convert_to_score(temp):
        return 1 + sum(temp >= threshold for threshold in (10, 18, 25, 30))
