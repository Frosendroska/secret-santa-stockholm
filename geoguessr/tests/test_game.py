import json
import math
import tempfile
import unittest
from pathlib import Path

from game import Album, Game, Problem, coordinates, distance, load_album, score


class Places:
    def nearest(self, lat, lng):
        return None


PARIS = {"id": "p", "lat": 48.8584, "lng": 2.2945, "name": "secret-paris.jpg"}
RIO = {"id": "r", "lat": -22.9519, "lng": -43.2105, "name": "secret-rio.heic"}


class RoundTests(unittest.TestCase):
    def setUp(self):
        self.game = Game({"photos": [PARIS, RIO]}, Places())
        self.join("a", "Маша")
        self.join("b", "Саша")

    def join(self, token, name):
        self.game.act({"action": "join", "name": name}, False, token)

    def host(self, action):
        self.game.act({"action": action, "round": self.game.round_id}, True, "")

    def answer(self, token, where):
        self.game.act(dict(where, action="guess", round=self.game.round_id), False, token)

    def test_scoring(self):
        self.assertAlmostEqual(distance({"lat": 0, "lng": 179}, {"lat": 0, "lng": -179}), 222.39, places=2)
        self.assertEqual(score(distance(PARIS, PARIS)), 5000)
        self.assertEqual(score(.025), 5000)
        scores = [score(km) for km in (0, .1, 1, 10, 100, 1000, 10000, 20015)]
        self.assertTrue(all(a > b for a, b in zip(scores, scores[1:])))
        self.assertTrue(0 <= scores[-1] <= 5)

    def test_rejects_bad_coordinates(self):
        for lat, lng in [(91, 0), (0, -181), (math.nan, 0), (0, math.inf), ("33", 2), (True, None)]:
            with self.assertRaises(Problem):
                coordinates({"lat": lat, "lng": lng})

    def test_name_and_permissions(self):
        for name in ("мАША ", "  ", "\u200b", "x"*21):
            with self.assertRaises(Problem):
                self.join("c", name)
        for action in ("start", "kick", "reset", "reveal", "next"):
            with self.assertRaises(Problem):
                self.game.act({"action": action}, False, "b")
        self.assertEqual(self.game.state(False, "stranger")["players"], [])

    def test_no_spoilers_or_vote_replacement(self):
        self.host("start")
        self.answer("a", RIO)
        for host, token in [(False, "b"), (False, "stranger"), (True, "")]:
            value = json.dumps(self.game.state(host, token))
            for private in (str(PARIS["lat"]), str(RIO["lat"]), "secret", '"point"', '"target"'):
                self.assertNotIn(private, value)
        self.assertEqual(self.game.state(False, "a")["guess"], coordinates(RIO))
        with self.assertRaises(Problem):
            self.answer("a", PARIS)
        with self.assertRaises(Problem):
            self.join("c", "Третий")
        with self.assertRaises(Problem):
            self.host("next")
        self.assertEqual(self.game.phase, "guess")

    def test_auto_reveal_and_manual_advance(self):
        self.host("start")
        first = self.game.round_id
        self.answer("a", PARIS)
        self.assertEqual(self.game.phase, "guess")
        self.answer("b", RIO)
        self.assertEqual(self.game.phase, "reveal")
        self.assertEqual(self.game.results["target"], coordinates(PARIS))
        self.assertEqual(self.game.people["a"]["total"], 5000)
        with self.assertRaises(Problem):
            self.host("reveal")
        self.host("next")
        with self.assertRaises(Problem):
            self.game.act(dict(PARIS, action="guess", round=first), False, "a")
        self.answer("b", RIO)
        self.answer("a", PARIS)
        self.host("next")
        self.assertEqual(self.game.phase, "final")
        self.assertEqual(self.game.people["a"]["total"], self.game.people["b"]["total"])
        self.host("reset")
        self.assertEqual(len(self.game.people), 2)
        self.assertEqual(self.game.people["a"]["total"], 0)

    def test_force_end_awards_zero_for_no_answer(self):
        self.host("start")
        self.answer("a", PARIS)
        self.host("reveal")
        self.assertEqual(self.game.results["rows"][-1]["points"], 0)
        self.assertIsNone(self.game.results["rows"][-1]["km"])


class AlbumTests(unittest.TestCase):
    def test_editor_and_game_have_separate_storage(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            editor = Album(root, None)
            for image in (PARIS, RIO):
                (editor.folder / (image["id"]+".jpg")).touch()
            editor.edit({}, PARIS)
            editor.edit({"action": "publish"})
            original = load_album(root)
            editor.edit({}, dict(RIO, lat=None, lng=None))
            with self.assertRaises(Problem):
                editor.edit({"action": "publish"})
            self.assertEqual(load_album(root), original)
            reopened = Album(root, None)
            self.assertTrue(reopened.state()["dirty"])
            reopened.edit(dict(RIO, action="locate"))
            reopened.edit({"action": "move", "id": "r", "forward": False})
            reopened.edit({"action": "publish"})
            self.assertFalse(Album(root, None).state()["dirty"])
            self.assertEqual(load_album(root)["photos"][0]["lat"], RIO["lat"])
            reopened.edit({"action": "clear"})
            self.assertEqual(len(load_album(root)["photos"]), 2)
            reopened.edit({"action": "restore"})
            self.assertEqual(len(reopened.photos), 2)
