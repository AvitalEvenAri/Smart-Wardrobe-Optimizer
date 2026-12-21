"""Explicit city search for personal use. Never send profile or wardrobe data."""

import math

import requests

from weather_service import WeatherService


def fetch(url, **params):
    response = requests.get(url, params=params, timeout=(3, 6), allow_redirects=False)
    if response.status_code != 200:
        raise ValueError
    return response.json()


def forecast(city, day, hour):
    try:
        place = fetch("https://geocoding-api.open-meteo.com/v1/search", name=city.strip(), count=1)[
            "results"
        ][0]
        hourly = fetch(
            "https://api.open-meteo.com/v1/forecast",
            latitude=place["latitude"],
            longitude=place["longitude"],
            timezone="auto",
            forecast_days=7,
            hourly="apparent_temperature,precipitation_probability",
        )["hourly"]
        slot = f"{day.isoformat()}T{hour:02}:00"
        index = hourly["time"].index(slot)
        temp = hourly["apparent_temperature"][index]
        rain = hourly["precipitation_probability"][index]
        if type(temp) not in (float, int) or not math.isfinite(temp):
            return None
        return {
            "place": f"{place['name']}, {place['country_code']}",
            "time": slot,
            "temperature": round(temp, 1),
            "score": WeatherService._convert_to_score(temp),
            "rain": rain if type(rain) in (int, float) and 0 <= rain <= 100 else None,
        }
    except (
        requests.RequestException,
        ValueError,
        IndexError,
        KeyError,
        TypeError,
        AttributeError,
        OverflowError,
    ):
        return None
