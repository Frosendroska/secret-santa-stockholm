#!/usr/bin/env python3
"""The editor is loopback-only. The game also listens on one Wi-Fi/LAN address."""
import argparse
import ipaddress
import json
import mimetypes
import os
import re
import secrets
import subprocess
import sys
import tempfile
import threading
from http import cookies
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from cities import Cities
from game import Album, Game, Problem, check, load_album
from tiles import Tiles, TileError

BASE = Path(__file__).resolve().parent
STATIC = BASE / "static"
ROOT = BASE / "private"
DECK = BASE.parent / "output" / "01-show" / "index.html"
LIMIT = 64 * 1024**2


def lan_address():
    for device in ["en0", "en1", "en2", "en3", "en4", "en5", "en6", "en7"]:
        address = subprocess.run(["/usr/sbin/ipconfig", "getifaddr", device],
                                 capture_output=True, text=True).stdout.strip()
        if address and not ipaddress.ip_address(address).is_link_local:
            return address
    return None


class Application:
    def __init__(self, prep, addr, port, root, media, show=False):
        self.show = show
        self.mode = "prepare" if prep else "show" if show else "play"
        self.prep, self.root = prep, root
        self.local = f"http://127.0.0.1:{port}"
        self.link = f"http://{addr}:{port}" if addr else ""
        self.change = threading.Condition()
        self.version = secrets.randbits(42)
        self.tiles = Tiles(root / "tiles", self.link or self.local)
        self.cities = Cities()
        if prep:
            self.album = Album(root, media)
        else:
            self.game = Game(load_album(root), self.cities)
            self.mtime = self.album_time()
            if self.link:
                subprocess.run([media, "qr", self.link, root / "join.png"], check=True, timeout=15)

    def album_time(self):
        try:
            return (self.root / "album.json").stat().st_mtime_ns
        except FileNotFoundError:
            return 0

    def update(self):
        self.version += 1
        self.change.notify_all()

    def refresh(self):
        if not self.prep and self.game.phase == "lobby":
            mtime = self.album_time()
            if self.mtime != mtime:
                self.game.album = load_album(self.root)
                self.mtime = mtime
                self.update()

    def state(self, host, token):
        if self.prep:
            state = self.album.state()
        else:
            state = self.game.state(host, token)
            if host:
                state["link"] = self.link
        return dict(state, version=self.version)


class Server(ThreadingHTTPServer):
    request_queue_size = 100
    daemon_threads = True

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError, TimeoutError)):
            super().handle_error(request, client_address)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send(self, body, mime, status=200, cache="no-store"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        # Only the local presenter can frame the game, and only from this origin.
        embedded = self.app.show and self.host and self.route == "/fotomesto"
        self.send_header("X-Frame-Options", "SAMEORIGIN" if embedded else "DENY")
        ancestors = "'self'" if embedded else "'none'"
        policy = ("default-src 'self'; style-src 'self' 'unsafe-inline'; "
                  f"frame-ancestors {ancestors}; base-uri 'none'; form-action 'self'; ")
        if self.app.show and self.host and self.route == "/":
            # The packaged deck has one inline script, local image previews and embedded audio.
            policy += "script-src 'unsafe-inline'; img-src 'self' data: blob:; media-src data:; "
        else:
            policy += "img-src 'self' data:; "
        self.send_header("Content-Security-Policy", policy)
        if getattr(self, "issue_cookie", False):
            self.send_header("Set-Cookie", f"player={self.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400")
        self.end_headers()
        self.wfile.write(body)

    def reply(self, body, status=200):
        self.send(json.dumps(body, ensure_ascii=False, allow_nan=False).encode(), "application/json; charset=utf-8", status)

    def file(self, path, cache="no-store"):
        if not path.is_file():
            return self.reply({"error": "Файл не найден."}, 404)
        self.send(path.read_bytes(), mimetypes.guess_type(str(path))[0] or "application/octet-stream", cache=cache)

    def handle_request(self):
        self.connection.settimeout(75)
        self.app = app = self.server.app
        local = self.client_address[0] == "127.0.0.1" and self.server.server_address[0] == "127.0.0.1"
        allowed = {app.local, app.local.replace("127.0.0.1", "localhost")} if local else {app.link}
        if "http://" + self.headers.get("Host", "") not in allowed or self.headers.get("Origin", next(iter(allowed))) not in allowed:
            return self.reply({"error": "Откройте игру по ссылке из QR-кода."}, 403)
        self.host = local and self.headers.get("X-View") != "phone"
        jar = cookies.SimpleCookie()
        try:
            jar.load(self.headers.get("Cookie", ""))
        except cookies.CookieError:
            pass
        self.token = jar["player"].value if "player" in jar else ""
        url = urlsplit(self.path)
        self.route = url.path
        self.query = parse_qs(url.query)
        if not app.prep and not self.host and not re.fullmatch("[0-9a-f]{48}", self.token):
            self.token = secrets.token_hex(24)
            self.issue_cookie = self.route == "/api/state"
        try:
            if self.command == "POST":
                self.post()
            else:
                self.get()
        except Problem as ex:
            self.reply({"error": str(ex)}, 400)
        except (ValueError, KeyError, TypeError, UnicodeError):
            self.reply({"error": "Проверьте переданные данные."}, 400)
        except TileError:
            self.send(b"", "text/plain", 502)
        except (ConnectionResetError, BrokenPipeError, TimeoutError):
            pass
        except Exception:
            self.reply({"error": "Не удалось выполнить действие. Проверьте окно Терминала на Mac."}, 500)
            raise

    do_GET = do_POST = handle_request

    def get(self):
        app, path = self.app, self.route
        if path == "/api/status" and self.host:
            return self.reply({"app": "FotoMesto", "mode": app.mode})
        if app.show and self.host:
            if path == "/":
                # Keep the downloadable file self-contained and unaware of any private album.
                page = DECK.read_bytes().replace(b'<html lang="ru">', b'<html lang="ru" data-fotomesto>', 1)
                return self.send(page, "text/html; charset=utf-8")
            if path == "/fotomesto":
                return self.file(STATIC / "index.html")
        if path in ("/", "/play"):
            return self.file(STATIC / "index.html")
        if path.startswith("/static/"):
            file = (STATIC / unquote(path[8:])).resolve()
            check(STATIC in file.parents, "Нет такого файла.")
            return self.file(file, "public, max-age=86400" if file.parent.name in ("fonts", "vendor") else "no-cache")
        if path == "/api/state":
            after = self.query.get("after", [""])[0]
            with app.change:
                app.refresh()
                if after == str(app.version):
                    app.change.wait(3 if not app.prep and app.game.phase == "lobby" else 12)
                app.refresh()
                state = app.state(self.host, self.token)
            return self.reply(state)
        if path == "/api/qr" and self.host and not app.prep and app.link:
            return self.file(app.root / "join.png")
        if path == "/api/photo" and self.host:
            with app.change:
                if app.prep:
                    key = self.query.get("id", [""])[0]
                    check(any(p["id"] == key for p in app.album.photos), "Фото не найдено.")
                else:
                    check(app.game.phase in ("guess", "reveal") and self.query.get("round") == [app.game.round_id],
                          "Сейчас нет активного снимка.")
                    key = app.game.photo["id"]
            return self.file(app.root / "photos" / (key + ".jpg"), "private, max-age=1800")
        if path == "/api/cities":
            q = self.query.get("q", [""])[0].strip()[:80]
            return self.reply(app.cities.search(q) if len(q) >= 2 else [])
        tile = re.fullmatch(r"/tiles/(\d{1,2})/(\d{1,6})/(\d{1,6})\.png", path)
        if tile:
            referer = self.headers.get("Referer") or ("http://" + self.headers["Host"] + "/")
            check(any(x and referer.startswith(x+"/") for x in (app.link, app.local, app.local.replace("127.0.0.1", "localhost"))),
                  "Откройте карту из игры.")
            png, age = app.tiles.get(*map(int, tile.groups()), referer)
            return self.send(png, "image/png", cache=f"private, max-age={age}")
        self.reply({"error": "Страница не найдена."}, 404)

    def post(self):
        app = self.app
        check(self.headers.get("X-FotoMesto") == "1", "Откройте игру в браузере.")
        length = int(self.headers.get("Content-Length", "0"))
        if self.route == "/api/upload" and app.prep and self.host:
            check(0 < length <= LIMIT, "Нужен непустой файл до 64 МБ.")
            name = unquote(self.headers.get("X-File", "Фото"))
            with tempfile.NamedTemporaryFile(dir=app.root) as file:
                left = length
                while left:
                    block = self.rfile.read(min(left, 1024*1024))
                    check(block, "Передача фото прервалась.")
                    file.write(block)
                    left -= len(block)
                file.flush()
                image = app.album.convert(file.name, name)
            with app.change:
                app.album.edit({}, image)
                app.update()
                return self.reply(image)
        check(self.route == "/api/action" and 0 < length <= 8192, "Неверный запрос.")
        data = json.loads(self.rfile.read(length))
        check(isinstance(data, dict), "Неверный запрос.")
        with app.change:
            app.refresh()
            if app.prep:
                check(self.host, "Редактор доступен только на Mac.")
                app.album.edit(data)
            else:
                app.game.act(data, self.host, self.token)
            app.update()
            state = app.state(self.host, self.token)
        self.reply(state)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["prepare", "play", "show"])
    parser.add_argument("--port", type=int)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--address", type=ipaddress.IPv4Address)
    args = parser.parse_args()
    prep = args.mode == "prepare"
    show = args.mode == "show"
    if show and not DECK.is_file():
        sys.exit("Не найден файл показа output/01-show/index.html.")
    port = args.port or {"prepare": 8766, "play": 8765, "show": 8000}[args.mode]
    addr = None if prep else (str(args.address) if args.address else lan_address())
    os.umask(0o077)
    ROOT.mkdir(exist_ok=True)
    try:
        local = Server(("127.0.0.1", port), Handler)
    except OSError:
        # A second double-click reopens this launcher without losing a live match.
        connection = HTTPConnection("127.0.0.1", port, timeout=1)
        try:
            connection.request("GET", "/api/status")
            info = json.loads(connection.getresponse().read(128))
            if info == {"app": "FotoMesto", "mode": args.mode}:
                if not args.no_open:
                    subprocess.run(["/usr/bin/open", f"http://127.0.0.1:{port}"])
                print("ФотоМесто уже запущено в другом окне Терминала.")
                return
        except (OSError, ValueError, HTTPException):
            pass
        finally:
            connection.close()
        sys.exit(f"Порт {port} уже занят. Закройте приложение, которое его использует, или укажите другой порт.")
    network = Server((addr, port), Handler) if addr else None
    local.app = app = Application(prep, addr, port, ROOT, ROOT / "media", show=show)
    if network:
        network.app = app
        threading.Thread(target=network.serve_forever, daemon=True).start()
        print("Для игроков  ", app.link)
    print("Откройте на Mac  ", app.local)
    print("Оставьте это окно открытым. Для остановки нажмите Control + C.", flush=True)
    if not args.no_open:
        subprocess.run(["/usr/bin/open", app.local])
    try:
        local.serve_forever()
    except KeyboardInterrupt:
        print("\nДо встречи!")
    finally:
        if network:
            network.shutdown()
            network.server_close()
        local.server_close()


if __name__ == "__main__":
    main()
