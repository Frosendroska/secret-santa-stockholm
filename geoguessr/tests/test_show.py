"""Integration boundaries between the standalone deck, host and phones."""
import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

from server import Application, DECK, Handler, Server


class ShowTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        server = Server(("127.0.0.1", 0), Handler)
        self.addCleanup(server.server_close)
        self.port = server.server_port
        server.app = Application(False, None, self.port, Path(tmp.name), None, show=True)
        self.app = server.app
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)

    def get(self, path, **headers):
        client = HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            client.request("GET", path, headers=headers)
            response = client.getresponse()
            return response.status, response.headers, response.read()
        finally:
            client.close()

    def test_presentation_routes(self):
        status, headers, deck = self.get("/")
        self.assertEqual(status, 200)
        self.assertIn(b'<html lang="ru" data-fotomesto>', deck)
        self.assertIn(b"gameWindow.src='/fotomesto'", deck)
        self.assertNotIn(b'<html lang="ru" data-fotomesto>', DECK.read_bytes())
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        self.assertEqual(json.loads(self.get("/api/status")[2])["mode"], "show")
        status, headers, frame = self.get("/fotomesto")
        self.assertEqual(status, 200)
        self.assertIn("frame-ancestors 'self'", headers["Content-Security-Policy"])
        self.assertEqual(headers["X-Frame-Options"], "SAMEORIGIN")
        self.assertIn(b'/static/app.js', frame)
        self.assertIn(b'fotomesto:', self.get('/static/show.js')[2])
        self.assertEqual(self.get('/private/album.json')[0], 404)

    def test_phone_view_has_no_presentation_or_host_controls(self):
        phone = {"X-View": "phone"}
        self.assertNotIn(b"const voices=", self.get("/", **phone)[2])
        self.assertEqual(self.get("/fotomesto", **phone)[0], 404)
        view = json.loads(self.get("/api/state", **phone)[2])
        self.assertEqual(view["role"], "phone")
        self.assertNotIn("link", view)
        self.assertEqual(self.get("/api/photo", **phone)[0], 404)

    def test_original_game_launch_stays_standalone(self):
        self.app.show = False
        status, headers, page = self.get("/")
        self.assertEqual(status, 200)
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        self.assertIn(b'/static/app.js', page)
        self.assertEqual(self.get("/fotomesto")[0], 404)
