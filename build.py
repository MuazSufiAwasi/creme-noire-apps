"""Build the standalone till into this folder's root: index.html, sw.js, manifest, icons, xlsx library.

Run:  python build.py
Edit the page in src/till.html and the starter menu below, then run this again.
"""
import json, pathlib, urllib.request
from PIL import Image, ImageDraw, ImageFont

root = pathlib.Path(__file__).resolve().parent
lib = root / "xlsx.full.min.js"  # the Excel library, served beside index.html
if not lib.exists():
    urllib.request.urlretrieve("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js", lib)

VERSION = "15"  # raise this when you publish a change, so iPads pick up the new files


def item(name, cat, price_sen, sort, active=True):
    """Prices are in sen (RM9.00 = 900). Cost is left empty; set it in the app's Menu screen."""
    return {"name": name, "cat": cat, "price": price_sen, "cost": None, "active": active, "sort": sort}


# Starter menu: loaded only the first time the app opens on a device with no menu.
MENU = {
    "beef-classic": item("Beef Roll Classic", "Rolls", 900, 1),
    "beef-bolognese": item("Beef Roll Bolognese", "Rolls", 1200, 2),
    "beef-bigmac": item("Beef Roll Big Mac", "Rolls", 1300, 3),
    "sausage-classic": item("Sausage Roll Classic", "Rolls", 700, 4),
    "prawn-classic": item("Shrimp Roll Classic", "Rolls", 1200, 5),
    "crab-classic": item("Crab Roll Classic", "Rolls", 700, 6),
    "crab-mentai": item("Crab Roll Mentai", "Rolls", 1000, 7, active=False),  # not on the 11 Dec 2026 poster: hidden, not deleted
    "ckt-biasa": item("Char Kuey Teow Biasa", "Char Kuey Teow", 600, 7.1),
    "ckt-kerang": item("Char Kuey Teow Kerang", "Char Kuey Teow", 800, 7.2),
    "ckt-udang": item("Char Kuey Teow Udang", "Char Kuey Teow", 1000, 7.3),
    "ckt-special": item("Char Kuey Teow Special", "Char Kuey Teow", 1200, 7.4),
    "cheesy-wedges": item("Cheesy Wedges", "Sides", 600, 8),
    "soup-garlic-bread": item("Mushroom Soup + Garlic Bread", "Sides", 800, 9),
    "teh-ais-regular": item("Creamy Teh Ais (Regular)", "Drinks", 300, 10),
    "teh-ais-big": item("Creamy Teh Ais (Big)", "Drinks", 500, 11),
    "green-tea-regular": item("Green Tea (Regular)", "Drinks", 300, 12),
    "green-tea-big": item("Green Tea (Big)", "Drinks", 500, 13),
    "cloud-cake": item("Cloud Cake", "Dessert", 1500, 14),
    "cheese-sauce": item("Cheese Sauce", "Add-ons", 200, 15),
    "cream-cheese": item("Cream Cheese", "Add-ons", 200, 16),
}
# Menu changes for devices that already have a menu. Raise MENU_REV with every new set of changes.
# "was" must still match on the device, so a price or name changed by hand in the app is never overwritten.
MENU_REV = 3  # 2 = posters as of 11 Dec 2026; 3 = the same changes again, because version 8 could save only one of them
MENU_PATCH = [
    {"id": "sausage-classic", "was": {"price": 800}, "now": {"price": 700}},
    {"id": "prawn-classic", "was": {"name": "Prawn Roll Classic"}, "now": {"name": "Shrimp Roll Classic"}},
    {"id": "beef-bigmac", "was": {"name": "Beef Roll Bigmac"}, "now": {"name": "Beef Roll Big Mac"}},
    {"id": "crab-mentai", "was": {"active": True, "price": 1000}, "now": {"active": False}},
    {"id": "ckt-biasa", "add": True}, {"id": "ckt-kerang", "add": True}, {"id": "ckt-udang", "add": True}, {"id": "ckt-special", "add": True},
]
(root / "src" / "menu.json").write_text(json.dumps({"items": MENU}, ensure_ascii=False, indent=1), encoding="utf-8")

page = (root / "src" / "till.html").read_text(encoding="utf-8")
cdn = '<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>'
assert cdn in page, "the page no longer loads the xlsx library from the expected URL"
page = page.replace(cdn, '<script src="xlsx.full.min.js"></script>')
head = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-title" content="CN Till"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
    '<meta name="theme-color" content="#5E1220"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png">'
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);box-sizing:border-box}'
    'body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>'
    '<script>window.__TILL_STANDALONE__=true;window.__TILL_DEFAULT_MENU__=' + json.dumps(MENU, ensure_ascii=False) + ';window.__TILL_MENU_REV__=' + str(MENU_REV) + ';window.__TILL_MENU_PATCH__=' + json.dumps(MENU_PATCH) + ';</script>'
    '<script src="firebase-config.js"></script>'
    '</head><body>'
)
(root / "index.html").write_text(head + page + "</body></html>", encoding="utf-8")

(root / "manifest.webmanifest").write_text(json.dumps({
    "name": "Crème Noire Till", "short_name": "CN Till", "start_url": "./", "scope": "./", "display": "standalone",
    "background_color": "#5E1220", "theme_color": "#5E1220",
    "icons": [{"src": "icon-180.png", "sizes": "180x180", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}],
}, ensure_ascii=False, indent=1), encoding="utf-8")

(root / "sw.js").write_text("""/* Keeps the till working without internet after the first visit. Network first, cached copy as fallback. */
const CACHE = 'cn-till-v%s';
const FILES = ['./', 'index.html', 'firebase-config.js', 'xlsx.full.min.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && new URL(e.request.url).origin === self.location.origin) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('index.html'))));
});
""" % VERSION, encoding="utf-8")


def icon(size):
    im = Image.new("RGB", (size, size), "#5E1220"); d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype("impact.ttf", int(size * 0.46))
    except OSError: f = ImageFont.load_default()
    box = d.textbbox((0, 0), "CN", font=f)
    d.text(((size - (box[2] - box[0])) / 2 - box[0], (size - (box[3] - box[1])) / 2 - box[1]), "CN", font=f, fill="#F8E7A9")
    im.save(root / f"icon-{size}.png")


icon(180); icon(512)
(root / ".nojekyll").write_text("", encoding="utf-8")
print("built:", ", ".join(n for n in ["index.html", "sw.js", "manifest.webmanifest", "xlsx.full.min.js", "icon-180.png", "icon-512.png"] if (root / n).exists()))
