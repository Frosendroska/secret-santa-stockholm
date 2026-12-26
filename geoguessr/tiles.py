"""On-demand map tiles for the current viewport, shared by players on the LAN."""
import hashlib
import json
import os
import re
import tempfile
import threading
import time
from concurrent.futures import Future
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError
from urllib.request import Request, urlopen


OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
WEEK = 7 * 86400
MAX_BYTES = 1024 * 1024


class TileError(Exception):
    pass


def _freshness(headers, now):
    control = headers.get("Cache-Control", "").lower()
    if any(key in control for key in ("no-store", "no-cache", "private")):
        return 0
    age = headers.get("Age", "0")
    age = int(age) if age.isdigit() else 0
    match = re.search(r'\bmax-age\s*=\s*"?(\d+)', control)
    if match:
        return max(WEEK, int(match[1]) - age)
    if headers.get("Expires"):
        try:
            return max(WEEK, int(parsedate_to_datetime(headers["Expires"]).timestamp() - now))
        except (ValueError, TypeError, OverflowError):
            pass
    return WEEK


def _png(data):
    return (45 < len(data) <= MAX_BYTES
            and data.startswith(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR")
            and data.endswith(b"\0\0\0\0IEND\xaeB\x60\x82"))


class Tiles:
    def __init__(self, directory, origin):
        self.template = os.environ.get("FOTOMESTO_TILES") or OSM
        if not self.template.startswith("https://"):
            raise TileError("Для карты нужен адрес HTTPS.")
        provider = hashlib.sha256(self.template.encode()).hexdigest()[:16]
        self.folder = directory / provider
        self.folder.mkdir(parents=True, exist_ok=True)
        self.origin = origin.rstrip("/") + "/"
        self.slots = threading.BoundedSemaphore(4)
        self.lock = threading.Lock()
        self.pending = {}

    def get(self, z, x, y, referer):
        if not (all(type(v) is int for v in (z, x, y))
                and 0 <= z <= 19 and 0 <= x < (1 << z) and 0 <= y < (1 << z)):
            raise TileError("Неверные координаты карты.")
        key = (z, x, y)
        with self.lock:
            first = key not in self.pending
            future = self.pending.setdefault(key, Future())
        if not first:
            return future.result()
        try:
            path = self.folder / f"{z}-{x}-{y}.tile"
            url = self.template.format(z=z, x=x, y=y)
            future.set_result(self._tile(path, url, referer or self.origin))
        except Exception as exc:
            # Always wake every waiter, even if an upstream header was malformed.
            future.set_exception(TileError(str(exc)))
        finally:
            with self.lock:
                del self.pending[key]
        return future.result()

    def _tile(self, path, url, referer):
        # A single atomic file keeps the validators paired with the right pixels.
        meta, data = {}, None
        if path.is_file():
            try:
                with path.open("rb") as f:
                    info = json.loads(f.readline(8192))
                    pixels = f.read(MAX_BYTES + 1)
                if isinstance(info, dict) and _png(pixels):
                    remaining = int(info["until"] - time.time())
                    if remaining > 0:
                        return pixels, remaining
                    meta, data = info, pixels
            except (OSError, KeyError, ValueError, TypeError, OverflowError):
                pass  # An unreadable cache entry is a miss.
        headers = {"User-Agent": f"FotoMesto/1.0 (private LAN game; +{self.origin})",
                   "Referer": referer, "Accept": "image/png"}
        if meta.get("etag"):
            headers["If-None-Match"] = meta["etag"]
        if meta.get("modified"):
            headers["If-Modified-Since"] = meta["modified"]
        with self.slots:
            try:
                with urlopen(Request(url, headers=headers), timeout=7) as response:
                    data = response.read(MAX_BYTES + 1)
                    if response.status != 200 or not _png(data):
                        raise TileError("Сервер карты не вернул PNG.")
                    metadata = response.headers
                    meta = {}
            except HTTPError as exc:
                exc.close()
                if exc.code != 304 or data is None:
                    raise
                metadata = exc.headers
        now = time.time()
        ttl = _freshness(metadata, now)
        if ttl:
            meta.update(until=now + ttl, etag=metadata.get("ETag", meta.get("etag")),
                        modified=metadata.get("Last-Modified", meta.get("modified")))
            with tempfile.NamedTemporaryFile(dir=self.folder, delete=False) as f:
                f.write(json.dumps(meta).encode() + b"\n" + data)
            os.replace(f.name, path)
        else:
            path.unlink(missing_ok=True)
        return data, ttl
