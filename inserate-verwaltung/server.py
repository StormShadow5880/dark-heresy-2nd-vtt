#!/usr/bin/env python3
"""Inserate-Verwaltung: kleiner Webserver ohne externe Abhängigkeiten (nur Python-Standardbibliothek)."""
import base64, hmac, json, mimetypes, os, re, sqlite3, sys, uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

BASE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("DATA_DIR", BASE / "data"))
PHOTOS = DATA / "photos"
STATIC = BASE / "static"
PORT = int(os.environ.get("PORT", "8080"))
PASSWORD = os.environ.get("APP_PASSWORD", "")  # leer = kein Login
MAX_UPLOAD = 15 * 1024 * 1024
ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
STATUSES = {"entwurf", "aktiv", "reserviert", "verkauft", "archiviert"}
PLATFORM_STATUS = {"aktiv", "entfernt"}

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, description TEXT DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price REAL, negotiable INTEGER DEFAULT 0, condition TEXT DEFAULT '',
  location TEXT DEFAULT '', notes TEXT DEFAULT '', cost REAL,
  status TEXT NOT NULL DEFAULT 'entwurf', sold_price REAL, sold_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS platforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, url TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'aktiv',
  published_at TEXT, expires_at TEXT);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  filename TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0);
"""
DEFAULT_CATEGORIES = ["Elektronik", "Möbel & Wohnen", "Fahrzeuge & Zubehör",
                      "Kleidung", "Sport & Freizeit", "Bücher & Medien"]


def db():
    con = sqlite3.connect(DATA / "inserate.db")
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init():
    PHOTOS.mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.executescript(SCHEMA)
        if con.execute("SELECT COUNT(*) FROM categories").fetchone()[0] == 0:
            con.executemany("INSERT INTO categories(name) VALUES (?)", [(c,) for c in DEFAULT_CATEGORIES])


def now():
    return datetime.now().isoformat(timespec="seconds")


def num(v):
    if v in (None, ""):
        return None
    try:
        return float(str(v).replace(",", "."))
    except ValueError:
        raise ValueError("Ungültige Zahl: %r" % (v,))


def date_or_none(v):
    if not v:
        return None
    datetime.strptime(v, "%Y-%m-%d")
    return v


def all_listings(con, listing_id=None):
    where, args = ("WHERE id = ?", (listing_id,)) if listing_id else ("", ())
    rows = [dict(r) for r in con.execute("SELECT * FROM listings %s ORDER BY id DESC" % where, args)]
    for r in rows:
        r["negotiable"] = bool(r["negotiable"])
        r["platforms"] = [dict(p) for p in con.execute(
            "SELECT id, platform, url, status, published_at, expires_at FROM platforms WHERE listing_id=? ORDER BY id", (r["id"],))]
        r["photos"] = [dict(p) for p in con.execute(
            "SELECT id, filename FROM photos WHERE listing_id=? ORDER BY position, id", (r["id"],))]
    return rows


def save_listing(con, data, listing_id=None):
    title = (data.get("title") or "").strip()
    if not title:
        raise ValueError("Titel fehlt")
    status = data.get("status", "entwurf")
    if status not in STATUSES:
        raise ValueError("Ungültiger Status")
    cat = data.get("category_id") or None
    vals = (title, data.get("description", ""), cat, num(data.get("price")),
            1 if data.get("negotiable") else 0, data.get("condition", ""),
            data.get("location", ""), data.get("notes", ""), num(data.get("cost")),
            status, num(data.get("sold_price")) if status == "verkauft" else None,
            date_or_none(data.get("sold_at")) if status == "verkauft" else None)
    if listing_id is None:
        cur = con.execute(
            "INSERT INTO listings(title,description,category_id,price,negotiable,condition,location,notes,cost,status,sold_price,sold_at,created_at,updated_at)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", vals + (now(), now()))
        listing_id = cur.lastrowid
    else:
        con.execute(
            "UPDATE listings SET title=?,description=?,category_id=?,price=?,negotiable=?,condition=?,location=?,notes=?,cost=?,status=?,sold_price=?,sold_at=?,updated_at=? WHERE id=?",
            vals + (now(), listing_id))
        con.execute("DELETE FROM platforms WHERE listing_id=?", (listing_id,))
    for p in data.get("platforms", []):
        name = (p.get("platform") or "").strip()
        if not name:
            continue
        pst = p.get("status", "aktiv")
        if pst not in PLATFORM_STATUS:
            raise ValueError("Ungültiger Plattform-Status")
        con.execute("INSERT INTO platforms(listing_id,platform,url,status,published_at,expires_at) VALUES (?,?,?,?,?,?)",
                    (listing_id, name, (p.get("url") or "").strip(), pst,
                     date_or_none(p.get("published_at")), date_or_none(p.get("expires_at"))))
    return listing_id


def delete_photo_file(name):
    try:
        (PHOTOS / name).unlink()
    except FileNotFoundError:
        pass


class Handler(BaseHTTPRequestHandler):
    server_version = "Inserate/1.0"

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # ---- Hilfsfunktionen
    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 1_000_000:
            raise ValueError("Anfrage zu groß")
        return json.loads(self.rfile.read(n) or b"{}")

    def authorized(self):
        if not PASSWORD:
            return True
        h = self.headers.get("Authorization", "")
        if h.startswith("Basic "):
            try:
                _, _, pw = base64.b64decode(h[6:]).decode().partition(":")
                return hmac.compare_digest(pw, PASSWORD)
            except Exception:
                return False
        return False

    def dispatch(self, method):
        if not self.authorized():
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Basic realm="Inserate", charset="UTF-8"')
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        path = urlparse(self.path).path
        try:
            if path.startswith("/api/"):
                self.api(method, path[5:])
            elif method == "GET":
                self.static(path)
            else:
                self.send_json({"error": "Nicht erlaubt"}, 405)
        except ValueError as e:
            self.send_json({"error": str(e)}, 400)
        except sqlite3.IntegrityError as e:
            self.send_json({"error": "Datenbankfehler: %s" % e}, 400)
        except Exception as e:  # noqa
            sys.stderr.write("Fehler: %r\n" % (e,))
            self.send_json({"error": "Serverfehler"}, 500)

    do_GET = lambda self: self.dispatch("GET")
    do_POST = lambda self: self.dispatch("POST")
    do_PUT = lambda self: self.dispatch("PUT")
    do_DELETE = lambda self: self.dispatch("DELETE")

    def static(self, path):
        if path == "/":
            path = "/index.html"
        if path.startswith("/photos/"):
            root, rel = PHOTOS, path[len("/photos/"):]
        else:
            root, rel = STATIC, path.lstrip("/")
        f = (root / unquote(rel)).resolve()
        if root.resolve() not in f.parents or not f.is_file():
            self.send_json({"error": "Nicht gefunden"}, 404)
            return
        body = f.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=86400" if root == PHOTOS else "no-cache")
        self.end_headers()
        self.wfile.write(body)

    # ---- API
    def api(self, method, route):
        parts = [p for p in route.split("/") if p]
        with db() as con:
            if parts == ["listings"]:
                if method == "GET":
                    return self.send_json(all_listings(con))
                if method == "POST":
                    lid = save_listing(con, self.read_json())
                    return self.send_json(all_listings(con, lid)[0], 201)
            elif len(parts) == 2 and parts[0] == "listings" and parts[1].isdigit():
                lid = int(parts[1])
                if method == "PUT":
                    save_listing(con, self.read_json(), lid)
                    return self.send_json(all_listings(con, lid)[0])
                if method == "DELETE":
                    files = [r[0] for r in con.execute("SELECT filename FROM photos WHERE listing_id=?", (lid,))]
                    con.execute("DELETE FROM listings WHERE id=?", (lid,))
                    for f in files:
                        delete_photo_file(f)
                    return self.send_json({"ok": True})
            elif len(parts) == 3 and parts[0] == "listings" and parts[1].isdigit() and parts[2] == "photos" and method == "POST":
                return self.upload(con, int(parts[1]))
            elif len(parts) == 2 and parts[0] == "photos" and parts[1].isdigit() and method == "DELETE":
                row = con.execute("SELECT filename FROM photos WHERE id=?", (int(parts[1]),)).fetchone()
                if row:
                    con.execute("DELETE FROM photos WHERE id=?", (int(parts[1]),))
                    delete_photo_file(row[0])
                return self.send_json({"ok": True})
            elif parts == ["categories"]:
                if method == "GET":
                    return self.send_json([dict(r) for r in con.execute("SELECT id, name FROM categories ORDER BY name")])
                if method == "POST":
                    name = (self.read_json().get("name") or "").strip()
                    if not name:
                        raise ValueError("Name fehlt")
                    cur = con.execute("INSERT INTO categories(name) VALUES (?)", (name,))
                    return self.send_json({"id": cur.lastrowid, "name": name}, 201)
            elif len(parts) == 2 and parts[0] == "categories" and parts[1].isdigit():
                cid = int(parts[1])
                if method == "PUT":
                    name = (self.read_json().get("name") or "").strip()
                    if not name:
                        raise ValueError("Name fehlt")
                    con.execute("UPDATE categories SET name=? WHERE id=?", (name, cid))
                    return self.send_json({"id": cid, "name": name})
                if method == "DELETE":
                    con.execute("DELETE FROM categories WHERE id=?", (cid,))
                    return self.send_json({"ok": True})
            elif parts == ["export"] and method == "GET":
                return self.send_json({
                    "exported_at": now(),
                    "categories": [dict(r) for r in con.execute("SELECT * FROM categories")],
                    "listings": all_listings(con)})
        self.send_json({"error": "Nicht gefunden"}, 404)

    def upload(self, con, lid):
        if not con.execute("SELECT 1 FROM listings WHERE id=?", (lid,)).fetchone():
            raise ValueError("Inserat existiert nicht")
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_UPLOAD:
            raise ValueError("Bild leer oder größer als 15 MB")
        ext = Path(unquote(self.headers.get("X-Filename", ""))).suffix.lower()
        if ext not in ALLOWED_EXT:
            raise ValueError("Nur JPG, PNG, WebP oder GIF erlaubt")
        name = uuid.uuid4().hex + ext
        (PHOTOS / name).write_bytes(self.rfile.read(n))
        pos = con.execute("SELECT COALESCE(MAX(position),0)+1 FROM photos WHERE listing_id=?", (lid,)).fetchone()[0]
        cur = con.execute("INSERT INTO photos(listing_id,filename,position) VALUES (?,?,?)", (lid, name, pos))
        self.send_json({"id": cur.lastrowid, "filename": name}, 201)


if __name__ == "__main__":
    init()
    print("Inserate-Verwaltung läuft auf Port %d (Login: %s)" % (PORT, "an" if PASSWORD else "aus"))
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
