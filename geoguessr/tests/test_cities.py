import unittest

from cities import Cities


class CityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cities = Cities()

    def test_names(self):
        for name, country, aliases in [
            ("Москва", "RU", ["Moscow", "Moskva", "МО"]),
            ("Париж", "FR", ["Paris", " Par "]),
            ("Прага", "CZ", ["Prague", "Praha"]),
            ("Нью-Йорк", "US", ["New York", "New York City", "нью йорк"]),
            ("Тбилиси", "GE", ["Tbilisi"]),
            ("Минск", "BY", ["Minsk"]),
            ("Вена", "AT", ["Vienna", "Wien"]),
            ("Берлин", "DE", ["Berlin", "берл"]),
            ("Токио", "JP", ["Tokyo", "東京"]),
            ("Рио-де-Жанейро", "BR", ["Rio de Janeiro", "рио де жанейро"]),
            ("Санкт-Петербург", "RU", ["СПб", "Питер", "Saint Petersburg"]),
            ("Мюнхен", "DE", ["München", "Munchen", "Munich"]),
        ]:
            for query in [name] + aliases:
                with self.subTest(query=query):
                    matches = self.cities.search(query)
                    self.assertLessEqual(len(matches), 7)
                    result = matches[0]
                    self.assertEqual((result["name"], result["country"]), (name, country))
                    self.assertEqual(set(result), {"name", "country", "lat", "lng"})
                    self.assertTrue(-90 <= result["lat"] <= 90)
                    self.assertTrue(-180 <= result["lng"] <= 180)

    def test_empty(self):
        for query in ("", "(", "<!>", None, "a" * 101):
            self.assertEqual(self.cities.search(query), [])

    def test_nearest(self):
        for lat, lng, name in [
            (48.8584, 2.2945, "Париж"),
            (-22.9519, -43.2105, "Рио-де-Жанейро"),
            (55.752, 37.616, "Москва"),
            (50.086, 14.427, "Прага"),
        ]:
            with self.subTest(lat=lat, lng=lng):
                self.assertEqual(self.cities.nearest(lat, lng), self.cities.search(name)[0])

    def test_antimeridian(self):
        self.assertEqual(self.cities.nearest(-17, 180), self.cities.nearest(-17, -180))
        self.assertIsNone(self.cities.nearest(float("nan"), 37))
