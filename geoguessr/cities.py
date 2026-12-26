"""Локальный поиск по выдержке из GeoNames. См. scripts/build_cities.py."""

import gzip
import math
import unicodedata
from bisect import bisect_left
from functools import lru_cache
from pathlib import Path


DATA = Path(__file__).resolve().parent / "resources" / "cities.tsv.gz"


def normalize(value):
    """Одинаковый ключ для «Рио-де-Жанейро» и «рио де жанейро», Köln и Koln."""
    value = value.casefold().replace("ё", "е")
    return "".join(c for c in unicodedata.normalize("NFD", value) if c.isalnum())


class Cities:
    def __init__(self):
        # В файле города уже упорядочены по убыванию населения.
        self._cities = []
        self._names = []
        self._latitudes = []
        with gzip.open(DATA, "rt", encoding="utf-8") as data:
            for index, line in enumerate(data):
                lat, lng, country, name, primary, variants, *districts = line.rstrip("\n").split("\t")
                lat, lng = float(lat), float(lng)
                self._cities.append((name, country, lat, lng))
                self._names.append(("|" + primary + "|", "|" + variants + "|"))
                self._latitudes.append((lat, lng, index))
                # У крупного города может быть несколько опорных точек.
                # В результате всегда возвращаем его основную координату.
                for district in districts:
                    y, x = map(float, district.split(","))
                    self._latitudes.append((y, x, index))
        self._latitudes.sort()

    def _result(self, index):
        name, country, lat, lng = self._cities[index]
        return dict(name=name, country=country, lat=lat, lng=lng)

    def search(self, query):
        if not isinstance(query, str) or not query or len(query) > 100:
            return []
        key = normalize(query)
        if not key:
            return []
        return [self._result(i) for i in self._matches(key)]

    @lru_cache(maxsize=256)
    def _matches(self, key):
        """Сортировка по точности совпадения, затем по числу жителей."""
        exact, prefix, partial = [], [], []
        use_exact = len(key) > 3
        start, full = "|" + key, "|" + key + "|"
        for index, (main, other) in enumerate(self._names):
            # Короткий ввод чаще бывает началом названия. Не поднимать
            # маленький Par над Парижем и город Мо над Москвой.
            if use_exact and (full in main or full in other):
                exact.append(index)
                if len(exact) == 7:
                    break
            elif start in main:
                prefix.append(index)
            elif start in other:
                partial.append(index)
        return (exact + prefix + partial)[:7]

    def nearest(self, lat, lng):
        if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90):
            return None
        index = self._closest(lat, lng)
        return self._result(index) if index is not None else None

    @lru_cache(maxsize=128)
    def _closest(self, lat, lng):
        # Смотрим в обе стороны по широте. Её разность — нижняя граница
        # углового расстояния, в том числе у полюсов и на 180-м меридиане.
        ordered = self._latitudes
        middle = bisect_left(ordered, (lat,))
        cos_lat = math.cos(math.radians(lat))
        best, nearest = math.inf, None
        for direction in (range(middle, len(ordered)), range(middle - 1, -1, -1)):
            for position in direction:
                y, x, index = ordered[position]
                delta = math.sin(math.radians(y - lat) / 2) ** 2
                if delta >= best:
                    break
                delta += cos_lat * math.cos(math.radians(y)) * math.sin(math.radians(x - lng) / 2) ** 2
                if delta < best:
                    best, nearest = delta, index
        return nearest
