"""One private, laptop-hosted game. All transitions run under the server's lock."""
import json
import math
import os
import random
import secrets
import subprocess
import tempfile
import unicodedata
from pathlib import Path


class Problem(Exception):
    pass


def check(ok, text):
    if not ok:
        raise Problem(text)


def coordinates(obj):
    lat, lng = obj.get("lat"), obj.get("lng")
    check(type(lat) in (float, int) and type(lng) in (float, int)
          and -90 <= lat <= 90 and -180 <= lng <= 180, "Выберите точку на карте.")
    return {"lat": lat, "lng": lng}


def distance(a, b):
    p, q = math.radians(a["lat"]), math.radians(b["lat"])
    delta = math.radians(a["lng"] - b["lng"])
    h = math.sin((q-p)/2)**2 + math.cos(p)*math.cos(q)*math.sin(delta/2)**2
    return 12742.0176 * math.asin(math.sqrt(max(0, min(1, h))))


def score(km):
    # Three distance scales keep both street-level and intercontinental guesses meaningful.
    d = max(0, km - .025)
    return round(1250*math.exp(-d/4) + 1500*math.exp(-d/180) + 2250*math.exp(-d/2600))


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def save_json(path, value):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf-8", delete=False) as f:
        json.dump(value, f, ensure_ascii=False, allow_nan=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def load_album(root):
    return read_json(root / "album.json", {"id": None, "photos": []})


class Album:
    def __init__(self, root, media):
        self.root, self.media = root, media
        self.draft = root / "draft.json"
        self.saved = load_album(root)
        self.photos = read_json(self.draft, self.saved["photos"][:])
        self.folder = root / "photos"
        self.folder.mkdir(exist_ok=True)

    def state(self):
        return {"role": "prepare", "photos": self.photos, "published": len(self.saved["photos"]),
                "dirty": self.photos != self.saved["photos"]}

    def convert(self, src, filename):
        key = secrets.token_hex(12)
        dest = self.folder / (key + ".jpg")
        try:
            proc = subprocess.run([self.media, "photo", src, dest], capture_output=True, timeout=60)
            if proc.returncode:
                raise Problem((proc.stderr.decode(errors="replace").strip().splitlines() or
                               ["Не удалось прочитать фото."])[-1][:170])
            info = json.loads(proc.stdout)
        except subprocess.TimeoutExpired:
            raise Problem("Не удалось обработать фото за минуту.")
        return dict(info, id=key, name=Path(filename).name[:160], source="gps" if info["lat"] is not None else "")

    def edit(self, data, converted=None):
        op = data.get("action")
        # Work on a copy so a failed validation or write leaves the current draft intact.
        photos = [p.copy() for p in self.photos]
        if op == "publish":
            check(photos, "Сначала добавьте фотографии.")
            check(all(p["lat"] is not None for p in photos), "Отметьте места для всех фотографий.")
            for p in photos:
                coordinates(p)
                check((self.folder / (p["id"]+".jpg")).is_file(), "Файл снимка не найден. Добавьте его заново.")
            value = {"id": secrets.token_hex(8), "photos": photos}
            save_json(self.root / "album.json", value)
            self.saved = value
            return
        if converted is not None:
            photos.append(converted)
        elif op == "clear":
            photos.clear()
        elif op == "restore":
            photos = self.saved["photos"][:]
        elif op == "shuffle":
            random.SystemRandom().shuffle(photos)
        else:
            index = next((i for i, p in enumerate(photos) if p["id"] == data.get("id")), None)
            check(index is not None, "Этой фотографии уже нет в альбоме.")
            if op == "delete":
                photos.pop(index)
            elif op == "locate":
                photos[index].update(coordinates(data), source="manual")
            elif op == "move":
                new = index + (1 if data.get("forward") else -1)
                check(0 <= new < len(photos), "Фотография уже с краю.")
                photos.insert(new, photos.pop(index))
            else:
                raise Problem("Неизвестное действие.")
        save_json(self.draft, photos)
        self.photos = photos


class Game:
    def __init__(self, album, cities):
        self.cities = cities
        self.people = {}
        self.album = album
        self.reset()

    def reset(self):
        self.phase = "lobby"
        self.index = -1
        self.round_id = None
        self.guesses = {}
        self.results = None
        for p in self.people.values():
            p["total"] = 0

    @property
    def photo(self):
        return self.album["photos"][self.index]

    def next_round(self):
        self.index += 1
        self.phase = "guess"
        self.round_id = secrets.token_hex(8)
        self.guesses = {}
        self.results = None

    def reveal(self):
        self.phase = "reveal"
        target = coordinates(self.photo)
        city = self.cities.nearest(**target)
        if city:
            city = dict(city, km=distance(city, target))
        rows = []
        for p in self.people.values():
            point = self.guesses.get(p["id"])
            km = distance(point, target) if point else None
            delta = score(km) if point else 0
            p["total"] += delta
            rows.append(dict(id=p["id"], point=point, km=km, points=delta))
        rows.sort(key=lambda r: r["km"] if r["km"] is not None else math.inf)
        self.results = {"target": target, "city": city, "rows": rows}

    def state(self, host, token):
        me = self.people.get(token)
        state = {"role": "host" if host else "phone", "phase": self.phase, "index": self.index,
                 "count": len(self.album["photos"]), "me": me["id"] if me else None,
                 "round": self.round_id, "players": [], "answers": len(self.guesses)}
        if not host and not me:
            return state
        state["players"] = [dict(p, done=p["id"] in self.guesses) for p in self.people.values()]
        if self.phase == "guess" and me:
            state["guess"] = self.guesses.get(me["id"])
        if self.phase == "reveal":
            state["result"] = self.results
        return state

    def act(self, data, host, token):
        op = data.get("action")
        if op == "join":
            check(not host and token, "Откройте ссылку из QR-кода на телефоне.")
            check(self.phase == "lobby", "Игра уже идёт. Дождитесь следующей партии.")
            name = data.get("name")
            check(isinstance(name, str), "Введите имя.")
            name = unicodedata.normalize("NFC", " ".join(name.split()))
            check(1 <= len(name) <= 20 and all(unicodedata.category(c) not in ("Cc", "Cf") for c in name),
                  "Введите имя длиной от 1 до 20 символов.")
            check(all(k == token or p["name"].casefold() != name.casefold() for k, p in self.people.items()),
                  "Это имя уже занято. Выберите другое.")
            check(token in self.people or len(self.people) < 40, "Все 40 мест заняты.")
            self.people.setdefault(token, {"id": secrets.token_hex(6), "total": 0})["name"] = name
            return
        if op == "leave":
            check(self.phase == "lobby", "Игра уже началась.")
            self.people.pop(token, None)
            return
        if op == "guess":
            check(not host and token in self.people, "Сначала войдите в игру.")
            check(self.phase == "guess" and self.round_id == data.get("round"), "Этот раунд уже закончился.")
            pid = self.people[token]["id"]
            check(pid not in self.guesses, "Вы уже отправили ответ.")
            self.guesses[pid] = coordinates(data)
            if len(self.guesses) == len(self.people):
                self.reveal()
            return
        check(host, "Этим управляет ведущий на ноутбуке.")
        if op == "kick":
            check(self.phase == "lobby", "Игра уже началась.")
            self.people = {k: p for k, p in self.people.items() if p["id"] != data.get("id")}
        elif op == "start":
            check(self.phase == "lobby", "Игра уже идёт.")
            check(self.album["photos"], "Сначала сохраните альбом через «Подготовить фото.command».")
            check(self.people, "Подождите, пока подключится хотя бы один игрок.")
            self.next_round()
        elif op == "reset":
            self.reset()
        elif op in ("reveal", "next"):
            check(data.get("round") == self.round_id, "Этот раунд уже закончился.")
            if op == "reveal":
                check(self.phase == "guess", "Ответ уже показан.")
                self.reveal()
            else:
                check(self.phase == "reveal", "Сначала дождитесь ответов.")
                if self.index + 1 == len(self.album["photos"]):
                    self.phase = "final"
                else:
                    self.next_round()
        else:
            raise Problem("Неизвестное действие.")
