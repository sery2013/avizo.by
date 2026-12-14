#!/usr/bin/env python3
"""Парсер акционных листовок salepost.by -> public.local_deals.

Листовка = акционная газета сети (Евроопт, Мила, GREEN...): обложка + страницы.
Отдельные товары не извлекаются, публикуется сама листовка со сроком действия.

Примеры:
    python scripts/deals_parser.py --dry-run --limit 5
    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python scripts/deals_parser.py
"""

from __future__ import annotations

import argparse
import datetime as dt
import html as htmllib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field

BASE = "https://salepost.by"
NATIONWIDE = "Вся Беларусь"
SOURCE = "salepost"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AvizoBot/1.0 (+https://avizo.by)"

MAX_PAGES = 24

NEW_SOURCES = ("hotskidki", "reklamnyeigry", "skidy", "lovesales")

CHAINS = {
    "evroopt": "Евроопт",
    "evroblack": "Евроопт",
    "evrovygoda": "Евроопт",
    "mila": "Мила",
    "majak": "Маяк",
    "3ceni": "Три цены",
    "groshyk": "Грошык",
    "hit": "Хит",
    "green": "Green",
    "green-new": "Green",
    "dionis": "Дионис",
    "gippo": "Гиппо",
    "gippo2": "Гиппо",
    "santa": "Санта",
    "santabum": "Санта",
    "santa2": "Санта",
    "santashok": "Санта",
    "svetofor": "Светофор",
    "oma": "ОМА",
    "kopeechka": "Копеечка",
    "dobronom": "Доброном",
    "unistore": "Unistore",
    "perekrestok": "Перекресток",
    "santoria": "Сантория",
    "almi": "Алми",
    "almi-special": "Алми",
    "zakrama": "Закрама",
    "sosedi": "Соседи",
    "univermag": "Универмаг Гомель",
    "galamart": "Галамарт",
    "martinn": "Мартин",
    "martin2": "Мартин",
    "vesta": "Веста",
    "kvartal": "Квартал вкуса",
    "radius": "Радиус",
    "prostore": "ProStore",
    "mile": "Mile",
    "belmarket": "Белмаркет",
    "belmarket_black": "Белмаркет",
    "prodtovary": "Продтовары",
    "we": "World Expert",
    "faberlic": "Faberlic",
    "oriflame": "Oriflame",
}

SHOPS = {"mila", "oma", "unistore", "univermag", "galamart", "we", "faberlic", "oriflame"}

CARD_RE = re.compile(
    r'<a[^>]+href="(?:https?:)?//salepost\.by/([\w\-]+)-salebook"[^>]*>(.*?)</a>',
    re.S,
)
PERIOD_RE = re.compile(r"(\d{2}\.\d{2}\.\d{4})\s*[-\u2013\u2014]\s*(\d{2}\.\d{2}\.\d{4})")
COVER_RE = re.compile(r'src="(?:https?:)?(//salepost\.by/salebook/([\w\-]+)/([\w\-]+)\.jpg)"')
TITLE_RE = re.compile(r"<title>(.*?)</title>", re.S)


@dataclass
class Flyer:
    slug: str
    chain: str
    promo: str
    date_from: dt.date
    date_to: dt.date
    cover: str
    pages: list[str] = field(default_factory=list)


def fetch(url: str, timeout: int = 30) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        raw = response.read()
    return raw.decode("utf-8", errors="replace")


def parse_date(value: str) -> dt.date:
    return dt.datetime.strptime(value, "%d.%m.%Y").date()


def parse_index(html: str) -> list[dict]:
    cards: list[dict] = []
    seen: set[str] = set()
    for match in CARD_RE.finditer(html):
        slug, inner = match.group(1), match.group(2)
        if slug in seen:
            continue
        text = htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", inner))).strip()
        period = PERIOD_RE.search(text)
        cover = COVER_RE.search(inner)
        if not period or not cover:
            continue
        seen.add(slug)
        cards.append(
            {
                "slug": slug,
                "chain_raw": text[: period.start()].strip(),
                "date_from": parse_date(period.group(1)),
                "date_to": parse_date(period.group(2)),
                "cover": "https:" + cover.group(1),
                "cover_dir": cover.group(2),
                "cover_name": cover.group(3),
            }
        )
    return cards


def parse_flyer(card: dict) -> Flyer:
    url = f"{BASE}/{card['slug']}-salebook"
    html = fetch(url)
    title_match = TITLE_RE.search(html)
    title = re.sub(r"\s+", " ", title_match.group(1)).strip() if title_match else ""

    prefix = f"{card['cover_dir']}/{card['cover_name']}"
    pages: list[str] = []
    for match in re.finditer(rf"(?:https?:)?//salepost\.by/salebook/{re.escape(prefix)}_(\d+)\.jpg", html):
        pages.append((int(match.group(1)), "https:" + match.group(0).split('"')[0]))
    ordered = [url for _, url in sorted(dict(pages).items())][:MAX_PAGES]
    if not ordered:
        ordered = [card["cover"]]

    chain = CHAINS.get(card["slug"]) or card["chain_raw"].title()
    promo = title
    if chain.lower() in promo.lower():
        promo = re.sub(re.escape(chain), "", promo, count=1, flags=re.I)
    promo = re.sub(r"^[\s.:,---]+", "", promo)
    promo = PERIOD_RE.sub("", promo)
    promo = re.sub(r"\b[Сс]\s+\d{2}\.\d{2}\.\d{4}.*$", "", promo).strip(" .,---")
    return Flyer(
        slug=card["slug"],
        chain=chain,
        promo=promo,
        date_from=card["date_from"],
        date_to=card["date_to"],
        cover=ordered[0],
        pages=ordered,
    )


def to_row(flyer: Flyer) -> dict:
    span = f"с {flyer.date_from:%d.%m.%Y} по {flyer.date_to:%d.%m.%Y}"
    heading = f"{flyer.chain}: {flyer.promo}" if flyer.promo else f"{flyer.chain}: акционная листовка"
    return {
        "title": heading[:120],
        "description": (
            f"Акционная листовка сети «{flyer.chain}», действует {span}. "
            "Все предложения и цены - на страницах листовки."
        ),
        "city": NATIONWIDE,
        "category": "shops" if flyer.slug in SHOPS else "food",
        "place_name": flyer.chain,
        "discount": "листовка",
        "valid_until": flyer.date_to.isoformat(),
        "photos": flyer.pages,
        "source": SOURCE,
        "source_id": flyer.slug,
        "source_url": f"{BASE}/{flyer.slug}-salebook",
        "is_active": True,
    }


def sb_get(table: str, params: dict[str, str]) -> list[dict]:
    url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not url or not key:
        return []
    query = "&".join(f"{name}={value}" for name, value in params.items())
    request = urllib.request.Request(
        f"{url}/rest/v1/{table}?{query}",
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode() or "[]")


def known_keys() -> tuple[set[tuple[str, str]], dict[str, list[dt.date]]]:
    try:
        rows = sb_get("local_deals", {"select": "source,source_id,place_name,valid_until", "limit": "5000"})
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return set(), {}
    ids = {(row.get("source") or "", row.get("source_id") or "") for row in rows}
    flyers: dict[str, list[dt.date]] = {}
    for row in rows:
        place = (row.get("place_name") or "").strip().lower()
        try:
            until = dt.date.fromisoformat(str(row.get("valid_until")))
        except (TypeError, ValueError):
            continue
        if place:
            flyers.setdefault(place, []).append(until)
    return ids, flyers


def same_flyer(flyers: dict[str, list[dt.date]], place: str, until: str | None) -> bool:
    """Одна и та же листовка с разных сайтов: та же сеть и срок в пределах недели."""
    if not place or not until:
        return False
    try:
        target = dt.date.fromisoformat(until)
    except ValueError:
        return False
    return any(abs((target - known).days) <= 7 for known in flyers.get(place.strip().lower(), []))


def collect_new_sources(limit: int, existing: list[dict] | None = None) -> list[dict]:
    import deals_sources as ds

    known_ids, known_flyers = known_keys()
    for row in existing or []:
        place, until = (row.get("place_name") or "").strip().lower(), row.get("valid_until")
        if place and until:
            try:
                known_flyers.setdefault(place, []).append(dt.date.fromisoformat(str(until)))
            except ValueError:
                pass
    per_source = max(4, limit // max(1, len(NEW_SOURCES)))
    rows: list[dict] = []
    for candidate in ds.collect(NEW_SOURCES):
        if (candidate.source, candidate.source_id) in known_ids:
            continue
        taken = sum(1 for row in rows if row["source"] == candidate.source)
        if taken >= per_source:
            continue
        try:
            row = ds.to_row(ds.enrich(candidate))
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            print(f"  skip {candidate.source}/{candidate.source_id}: {error}", file=sys.stderr)
            continue
        place = row["place_name"] or ""
        if same_flyer(known_flyers, place, row["valid_until"]):
            print(f"  дубль листовки: {row['title'][:60]}")
            continue
        if place and row["valid_until"]:
            try:
                known_flyers.setdefault(place.strip().lower(), []).append(dt.date.fromisoformat(row["valid_until"]))
            except ValueError:
                pass
        rows.append(row)
        print(f"  + {row['source']}: {row['title'][:70]} | до {row['valid_until']}")
        time.sleep(0.4)
    return rows


def upsert(rows: list[dict]) -> None:
    url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not url or not key:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (or use --print-sql)")

    owner = os.environ.get("PARSER_OWNER_ID") or "11111111-1111-4111-8111-111111111111"
    payload = [{**row, "owner_id": owner} for row in rows]
    request = urllib.request.Request(
        f"{url}/rest/v1/local_deals?on_conflict=source,source_id",
        data=json.dumps(payload).encode(),
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        print(f"upsert: {response.status} ({len(payload)} rows)")


def print_sql(rows: list[dict]) -> None:
    def q(value: str) -> str:
        return "'" + value.replace("'", "''") + "'"

    for row in rows:
        photos = ", ".join(q(url) for url in row["photos"])
        print(
            "insert into public.local_deals "
            "(owner_id, title, description, city, category, place_name, discount, valid_until, photos, source, source_id, source_url, is_active) values "
            f"('11111111-1111-4111-8111-111111111111', {q(row['title'])}, {q(row['description'])}, "
            f"{q(row['city'])}, {q(row['category'])}, {q(row['place_name'])}, {q(row['discount'])}, "
            f"{q(row['valid_until'])}, array[{photos}]::text[], {q(row['source'])}, {q(row['source_id'])}, "
            f"{q(row['source_url'])}, true) on conflict (source, source_id) do update set "
            "title = excluded.title, description = excluded.description, place_name = excluded.place_name, "
            "discount = excluded.discount, valid_until = excluded.valid_until, photos = excluded.photos, "
            "source_url = excluded.source_url, is_active = true, updated_at = now();"
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=12, help="сколько листовок обработать")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--print-sql", action="store_true")
    parser.add_argument("--delay", type=float, default=0.7)
    parser.add_argument("--no-sources", action="store_true", help="только листовки salepost.by")
    args = parser.parse_args(argv)

    cards = parse_index(fetch(BASE + "/"))
    today = dt.date.today()
    fresh = [card for card in cards if card["date_to"] >= today][: args.limit]
    print(f"листовок на сайте: {len(cards)}, актуальных взято: {len(fresh)}")

    rows: list[dict] = []
    for card in fresh:
        try:
            flyer = parse_flyer(card)
        except (urllib.error.URLError, TimeoutError) as error:
            print(f"skip {card['slug']}: {error}", file=sys.stderr)
            continue
        row = to_row(flyer)
        rows.append(row)
        print(f"- {row['title'][:70]} | до {row['valid_until']} | страниц: {len(row['photos'])}")
        time.sleep(args.delay)

    if not args.no_sources:
        try:
            extra = collect_new_sources(args.limit, rows)
        except Exception as error:  # новые источники не должны ронять листовки
            print(f"источники: пропущено ({type(error).__name__}: {error})", file=sys.stderr)
            extra = []
        print(f"новых акций с агрегаторов: {len(extra)}")
        rows += extra

    if args.dry_run:
        print(json.dumps(rows[:2], ensure_ascii=False, indent=2))
        return 0
    if args.print_sql:
        print_sql(rows)
        return 0
    upsert(rows)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
