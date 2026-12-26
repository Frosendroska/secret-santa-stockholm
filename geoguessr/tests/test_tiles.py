"""Use fake upstream responses only."""
import base64
import os
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from threading import Barrier
from unittest.mock import patch
from urllib.error import HTTPError

from tiles import Tiles, TileError, WEEK


PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk"
                       "+A8AAQUBAScY42YAAAAASUVORK5CYII=")
ORIGIN = "http://192.168.10.11:8765"
PAGE = ORIGIN + "/play?map=1"


def response(headers=None, body=PNG):
    fp = BytesIO(body)
    fp.status = 200
    fp.headers = headers or {}
    return fp


@patch.dict(os.environ, FOTOMESTO_TILES="")
@patch("tiles.urlopen")
class TestTiles(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_request_and_persistence(self, upstream):
        upstream.return_value = response({"Cache-Control": "public, max-age=800000"})
        tiles = Tiles(self.root, ORIGIN)
        upstream.assert_not_called()
        self.assertEqual(tiles.get(2, 1, 3, PAGE), (PNG, 800000))
        req = upstream.call_args.args[0]
        self.assertEqual(req.full_url, "https://tile.openstreetmap.org/2/1/3.png")
        self.assertEqual(req.get_header("Referer"), PAGE)
        self.assertIn("FotoMesto/", req.get_header("User-agent"))
        self.assertIn(ORIGIN, req.get_header("User-agent"))
        self.assertGreater(Tiles(self.root, ORIGIN).get(2, 1, 3, PAGE)[1], WEEK)
        upstream.assert_called_once()

    def test_expired_tile_and_304(self, upstream):
        modified = "Sun, 27 Dec 2020 18:02:06 GMT"
        upstream.side_effect = [
            response({"ETag": '"abc"', "Last-Modified": modified}),
            HTTPError(PAGE, 304, "Not Modified", {"Cache-Control": "max-age=901000"}, BytesIO())]
        tiles = Tiles(self.root, ORIGIN)
        with patch("tiles.time.time", return_value=1000):
            self.assertEqual(tiles.get(0, 0, 0, PAGE), (PNG, WEEK))
        with patch("tiles.time.time", return_value=1000 + WEEK):
            self.assertEqual(tiles.get(0, 0, 0, PAGE), (PNG, 901000))
            self.assertEqual(tiles.get(0, 0, 0, PAGE), (PNG, 901000))
        req = upstream.call_args.args[0]
        self.assertEqual(req.get_header("If-none-match"), '"abc"')
        self.assertEqual(req.get_header("If-modified-since"), modified)
        self.assertEqual(upstream.call_count, 2)

    def test_invalid_coords_do_not_make_requests(self, upstream):
        tiles = Tiles(self.root, ORIGIN)
        for xyz in [(0, 1, 0), (1, 0, -1), (-1, 0, 0), (20, 0, 0), (1.0, 0, 0)]:
            with self.assertRaises(TileError):
                tiles.get(*xyz, PAGE)
        upstream.assert_not_called()

    def test_errors_and_no_store(self, upstream):
        upstream.side_effect = [OSError(), response(body=b"<html>blocked</html>"),
                                response(body=PNG[:-4]), response({"Cache-Control": "no-store"}),
                                response()]
        tiles = Tiles(self.root, ORIGIN)
        for _ in range(3):
            with self.assertRaises(TileError):
                tiles.get(0, 0, 0, PAGE)
        self.assertEqual(tiles.get(0, 0, 0, PAGE), (PNG, 0))
        self.assertEqual(tiles.get(0, 0, 0, PAGE), (PNG, WEEK))

    def test_simultaneous_requests(self, upstream):
        def delayed(*args, **kwargs):
            time.sleep(.05)
            return response()

        tiles = Tiles(self.root, ORIGIN)
        start = Barrier(8)
        upstream.side_effect = delayed

        def get(_):
            start.wait(timeout=3)
            return tiles.get(1, 1, 1, PAGE)[0]

        with ThreadPoolExecutor(8) as pool:
            self.assertEqual(list(pool.map(get, range(8))), [PNG] * 8)
        upstream.assert_called_once()
