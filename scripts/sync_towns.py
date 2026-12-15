"""Собирает список городов и деревень Domovita из их карты сайта.

Пишет src/data/towns.json: имя, слаг, область, координаты и число объявлений
по каждому населённому пункту. Парсер и сайт читают этот файл.
"""

from __future__ import annotations

import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9",
}
BASE = "https://domovita.by"
SITEMAPS = ("sitemap-sale_flats.xml", "sitemap-rent_flats.xml", "sitemap-travel.xml")
SKIP = re.compile(r"(-oblast$|-st$|/area/)")

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "towns.json"
CITIES_FILE = ROOT / "src" / "data" / "cities.json"
REGION_IDS = {
    "Брестская область": "brest",
    "Витебская область": "vitebsk",
    "Гомельская область": "gomel",
    "Гродненская область": "grodno",
    "Минская область": "minsk",
    "Могилевская область": "mogilev",
    "Могилёвская область": "mogilev",
}


def session() -> requests.Session:
    s = requests.Session()
    s.headers.update(UA)
    return s


def sitemap_slugs(s: requests.Session, name: str) -> dict[str, set[str]]:
    """Возвращает {слаг: {разделы}} по ссылкам карты сайта."""
    try:
        text = s.get(f"{BASE}/{name}", timeout=60).text
    except Exception:
        return {}
    found: dict[str, set[str]] = {}
    for url in re.findall(r"<loc>([^<]+)</loc>", text):
        path = url[len(BASE):].strip("/")
        if name == "sitemap-travel.xml":
            match = re.match(r"travel/([a-z0-9\-]+)/", path)
            if match:
                found.setdefault(match.group(1), set()).add("daily")
            continue
        match = re.match(r"([a-z0-9\-]+)/", path)
        if match:
            kind = "rent" if "rent" in name else "sale"
            found.setdefault(match.group(1), set()).add(kind)
    return found


def town_kind(slug: str) -> str:
    """Приставка по слагу Domovita: d- деревня, ag- агрогородок, pos- посёлок."""
    if slug.startswith("d-"):
        return "д."
    if slug.startswith("ag-"):
        return "аг."
    if slug.startswith("pos-"):
        return "пос."
    return ""


def town_info(s: requests.Session, slug: str, sections: set[str]) -> dict | None:
    url = f"{BASE}/travel/{slug}/flats" if sections == {"daily"} else f"{BASE}/{slug}/flats/sale"
    try:
        page = s.get(url, timeout=30).text
    except Exception:
        return None
    found = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', page, re.S)
    if not found:
        return None
    try:
        data = json.loads(found.group(1))
    except ValueError:
        return None
    props = data.get("props", {}).get("pageProps", {})
    city = props.get("city") or {}
    name = str(city.get("name") or "").strip()
    if not name:
        return None
    listing = props.get("listingCardsFromSSR") or props.get("listingItemsFromSSR") or {}
    region = None
    coords = None
    kind = town_kind(str(city.get("slug") or slug))
    for item in listing.get("items") or []:
        address = item.get("address") or {}
        town = address.get("town") or {}
        region = (town.get("stateRegion") or {}).get("name") or region
        kind = str(town.get("type") or "").strip() or kind
        point = address.get("coords") or {}
        if coords is None and point.get("position_x") and point.get("position_y"):
            coords = [round(float(point["position_x"]), 4), round(float(point["position_y"]), 4)]
    return {
        "name": name,
        "slug": str(city.get("slug") or slug),
        "kind": kind,
        "region": region,
        "lat": coords[0] if coords else None,
        "lon": coords[1] if coords else None,
        "sections": sorted(sections),
    }


def main() -> None:
    s = session()
    slugs: dict[str, set[str]] = {}
    for name in SITEMAPS:
        for slug, sections in sitemap_slugs(s, name).items():
            slugs.setdefault(slug, set()).update(sections)
    slugs = {slug: sec for slug, sec in slugs.items() if not SKIP.search(slug)}
    print(f"населённых пунктов в карте сайта: {len(slugs)}")

    def work(item: tuple[str, set[str]]) -> dict | None:
        return town_info(s, *item)

    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = [row for row in pool.map(work, slugs.items()) if row]

    rows.sort(key=lambda row: row["name"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"записано {len(rows)} населённых пунктов в {OUT}")
    added = merge_cities(rows)
    print(f"добавлено в список городов сайта: {added}")


def merge_cities(rows: list[dict]) -> int:
    """Дописывает новые населённые пункты в src/data/cities.json по областям."""
    regions = json.loads(CITIES_FILE.read_text(encoding="utf-8"))
    known = {city for region in regions for city in region["cities"]}
    by_id = {region["id"]: region for region in regions}
    added = 0
    fresh: dict[str, list[str]] = {}
    for row in rows:
        name = row["name"]
        region_id = REGION_IDS.get(row.get("region") or "")
        if not region_id or name in known or region_id not in by_id:
            continue
        known.add(name)
        fresh.setdefault(region_id, []).append(name)
        added += 1
    for region_id, names in fresh.items():
        by_id[region_id]["cities"].extend(sorted(names))
    if added:
        CITIES_FILE.write_text(
            json.dumps(regions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    return added


if __name__ == "__main__":
    main()
