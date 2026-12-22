#!/usr/bin/env python3
"""Сбор акций с сайтов-агрегаторов: hotskidki, reklamnyeigry, skidy, lovesales.

Каждый источник отдаёт «кандидатов» со списком (дешёвый запрос) и умеет
дозагрузить карточку (enrich) только для тех, кого ещё нет в базе.
"""

from __future__ import annotations

import datetime as dt
import html as htmllib
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Callable, Iterable

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36"
NATIONWIDE = "Вся Беларусь"
COVER = "https://images.unsplash.com/photo-1607083206968-13611e3d76db?w=1200&q=70"

CITIES = ("Минск", "Гродно", "Брест", "Витебск", "Гомель", "Могилёв", "Бобруйск", "Барановичи", "Борисов", "Пинск", "Орша", "Мозырь")

SKIDY_CATEGORIES = {
    "Еда": "food",
    "Красота": "beauty",
    "Спорт": "fitness",
    "Покупки": "shops",
    "Товары": "shops",
    "Дети": "kids",
}

CHAIN_NAMES = {
    "евроопт": "Евроопт",
    "мила": "Мила",
    "санта": "Санта",
    "green": "Green",
    "гиппо": "Гиппо",
    "алми": "Алми",
    "соседи": "Соседи",
    "маяк": "Маяк",
    "грошык": "Грошык",
    "хит": "Хит",
    "копеечка": "Копеечка",
    "доброном": "Доброном",
    "fix price": "Fix Price",
    "ома": "ОМА",
    "белмаркет": "Белмаркет",
    "светофор": "Светофор",
}

LOVESALES_SHOPS = {"oma", "21vek", "galamart", "unistore", "univermag", "mebel", "tvoy", "5element", "onliner"}


def get(url: str, timeout: int = 30, attempts: int = 2) -> str:
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ru-RU,ru;q=0.9"})
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            last = error
            time.sleep(1.5 * (attempt + 1))
    raise last  # type: ignore[misc]


def meta(html: str, prop: str) -> str:
    match = re.search(rf'<meta[^>]+property="{re.escape(prop)}"[^>]+content="([^"]*)"', html)
    if not match:
        match = re.search(rf'<meta[^>]+content="([^"]*)"[^>]+property="{re.escape(prop)}"', html)
    return htmllib.unescape(match.group(1)).strip() if match else ""


def plain(value: str) -> str:
    return htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", value))).strip()


def parse_ru_date(value: str) -> dt.date | None:
    match = re.search(r"(\d{2})\.(\d{2})\.(\d{4})", value)
    if not match:
        return None
    try:
        return dt.date(int(match.group(3)), int(match.group(2)), int(match.group(1)))
    except ValueError:
        return None


MONTHS_RU = {
    "январ": 1, "феврал": 2, "март": 3, "апрел": 4, "ма": 5, "июн": 6,
    "июл": 7, "август": 8, "сентябр": 9, "октябр": 10, "ноябр": 11, "декабр": 12,
}
MONTH_PATTERN = r"(январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)\w*"


def _month_number(raw: str) -> int | None:
    key = raw.lower()
    for stem, number in MONTHS_RU.items():
        if key.startswith(stem):
            return number
    return None


def until_from(text: str) -> dt.date | None:
    """Конец акции: «до 20.01.2027», «по 20 декабря», «17-20 декабря»."""
    match = re.search(r"(?:до|по)\s*(\d{2}\.\d{2}\.\d{4})", text, re.I)
    if match:
        return parse_ru_date(match.group(1))
    match = re.search(r"(?:до|по)?\s*(?:\d{1,2}\s*[-–—]\s*)?(\d{1,2})\s+" + MONTH_PATTERN + r"(?:\s+(\d{4}))?", text, re.I)
    if not match:
        return None
    day = int(match.group(1))
    month = _month_number(match.group(2))
    if not month or not 1 <= day <= 31:
        return None
    year = int(match.group(3)) if match.group(3) else dt.date.today().year
    try:
        found = dt.date(year, month, day)
    except ValueError:
        return None
    if not match.group(3) and found < dt.date.today() - dt.timedelta(days=60):
        found = found.replace(year=year + 1)
    return found


def city_from(title: str) -> str:
    for city in CITIES:
        if city.lower() in title.lower():
            return city
    return NATIONWIDE


CATEGORY_HINTS = (
    ("beauty", r"красот|космет|маникюр|салон|духи|парфюм|стрижк|барбер|белита|витэкс"),
    ("fitness", r"фитнес|спорт|тренаж|бассейн|йог"),
    ("kids", r"дет(и|ск)|игрушк|малыш"),
    ("shops", r"обув|одежд|техник|товар|мебел|электроник|бытов|21\s*век|ома|плитк|керам|строймат|цум|универмаг|\bтц\b"),
    ("food", r"продукт|ед[аы]|меню|пицц|кофе|обед|суши|бургер|шаурм|евроопт|санта|мила|грошык|хит|green|копеечка|алми|светофор|доброном|магнит"),
)


def guess_category(title: str, default: str) -> str:
    for category, pattern in CATEGORY_HINTS:
        if re.search(pattern, title, re.I):
            return category
    return default


def clean_rss_title(title: str) -> str:
    title = re.sub(r"\s+(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)\w*\s+\d{4}$", "", title, flags=re.I)
    return title.strip(" ,--")


def cover_or_logo(url: str) -> str:
    if not url or "logo" in url.lower():
        return COVER
    year = re.search(r"/(20\d{2})/", url)
    if year and int(year.group(1)) < dt.date.today().year:
        return COVER
    return url


@dataclass
class Candidate:
    source: str
    source_id: str
    url: str
    title: str = ""
    description: str = ""
    city: str = NATIONWIDE
    category: str = "food"
    place_name: str = ""
    discount: str = ""
    valid_until: str | None = None
    photos: list[str] = field(default_factory=list)


# ---------- WordPress-ленты: hotskidki.by, reklamnyeigry.by ----------


def collect_rss(source: str, feed_url: str, category: str = "food") -> list[Candidate]:
    try:
        xml = get(feed_url)
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        print(f"  {source}: лента недоступна ({error})")
        return []
    items: list[Candidate] = []
    for block in re.findall(r"<item>(.*?)</item>", xml, re.S):
        title_match = re.search(r"<title>(.*?)</title>", block, re.S)
        link_match = re.search(r"<link>(.*?)</link>", block, re.S)
        if not title_match or not link_match:
            continue
        title = plain(title_match.group(1))
        url = htmllib.unescape(link_match.group(1)).split("?")[0].strip()
        slug = re.sub(r"[^a-z0-9\-]+", "-", url.rstrip("/").rsplit("/", 1)[-1].lower()).strip("-") or str(abs(hash(url)))
        pub = re.search(r"<pubDate>(.*?)</pubDate>", block, re.S)
        valid = None
        if pub:
            try:
                published = dt.datetime.strptime(pub.group(1).strip()[:25], "%a, %d %b %Y %H:%M:%S")
                valid = (published.date() + dt.timedelta(days=30)).isoformat()
            except ValueError:
                pass
        items.append(
            Candidate(
                source=source,
                source_id=slug,
                url=url,
                title=title,
                city=city_from(title),
                category=category,
                valid_until=valid,
            )
        )
    return items


def enrich_rss(candidate: Candidate) -> Candidate:
    try:
        html = get(candidate.url)
    except (urllib.error.URLError, TimeoutError, OSError):
        candidate.photos = [COVER]
        return candidate
    description = meta(html, "og:description")
    body = plain(html)
    candidate.description = (description or body[:400]).strip()
    image = meta(html, "og:image")
    if not image or "logo" in image.lower():
        year = str(dt.date.today().year)
        found = re.findall(r'<img[^>]+src="(https://[^"]*wp-content/uploads/[^"]+)"', html)
        image = next(
            (url for url in found if year in url and "logo" not in url.lower() and "icon" not in url.lower()),
            "",
        )
    candidate.photos = [cover_or_logo(image)]
    found = until_from(candidate.title) or until_from(description) or until_from(body[:4000]) or _date_or_none(candidate.valid_until)
    candidate.valid_until = found.isoformat() if found else None
    candidate.title = clean_rss_title(candidate.title)
    candidate.category = guess_category(candidate.title, candidate.category)
    place = re.search(
        r"(?<![а-яёa-z])(евроопт|мила|санта|green|гиппо|алми|соседи|маяк|грошык|хит|копеечка|доброном|fix\s*price|ома|белмаркет|светофор)(?![а-яёa-z])",
        candidate.title,
        re.I,
    )
    candidate.place_name = CHAIN_NAMES.get(re.sub(r"\s+", " ", place.group(1).lower()), "") if place else ""
    return candidate


def _date_or_none(value: str | None) -> dt.date | None:
    if not value:
        return None
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        return None


# ---------- skidy.by (Next.js, карточки /deals/<id>) ----------

SKIDY_PAGES = ("https://skidy.by/", "https://skidy.by/category/food", "https://skidy.by/category/goods", "https://skidy.by/category/beauty", "https://skidy.by/category/rest", "https://skidy.by/category/service")


def collect_skidy() -> list[Candidate]:
    seen: dict[str, Candidate] = {}
    for page in SKIDY_PAGES:
        try:
            html = get(page)
        except (urllib.error.URLError, TimeoutError, OSError):
            continue
        for deal_id in re.findall(r"/deals/(\d+)", html):
            if deal_id not in seen:
                seen[deal_id] = Candidate(source="skidy", source_id=deal_id, url=f"https://skidy.by/deals/{deal_id}", category="services")
    return list(seen.values())


def enrich_skidy(candidate: Candidate) -> Candidate:
    try:
        html = get(candidate.url)
    except (urllib.error.URLError, TimeoutError, OSError):
        candidate.photos = [COVER]
        return candidate
    title = meta(html, "og:title") or candidate.title
    title = re.sub(r"\s*[-]\s*скидка.*$", "", title, flags=re.I)
    title = re.sub(r",\s*(?:Минске|Гродно|Бресте|Витебске|Гомеле|Могилёве|Бобруйске)$", "", title, flags=re.I)
    candidate.title = title.strip(" ,--")
    candidate.description = meta(html, "og:description")
    candidate.photos = [cover_or_logo(meta(html, "og:image"))]
    crumbs = re.findall(r'"name":"([^"]{2,40})"', html)
    candidate.category = next(
        (SKIDY_CATEGORIES[c] for c in crumbs if c in SKIDY_CATEGORIES),
        guess_category(candidate.title, "services"),
    )
    candidate.city = city_from(candidate.title)
    candidate.discount = "скидка" if re.search(r"скидк|промокод|%", candidate.title, re.I) else ""
    candidate.valid_until = (
        until_from(candidate.title)
        or until_from(candidate.description)
        or until_from(plain(html)[:4000])
        or dt.date.today() + dt.timedelta(days=30)
    ).isoformat()
    return candidate


# ---------- lovesales.by (листовки, sitemap) ----------


def collect_lovesales() -> list[Candidate]:
    try:
        xml = get("https://lovesales.by/sitemap-leaflets.xml")
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        print(f"  lovesales: sitemap недоступен ({error})")
        return []
    items: list[Candidate] = []
    seen: set[str] = set()
    for url in re.findall(r"<loc>(.*?)</loc>", xml):
        parts = url.rstrip("/").split("/")
        if len(parts) < 6 or "magaziny" not in url:
            continue
        slug = parts[-2]
        if slug in seen:
            continue
        seen.add(slug)
        dates = re.findall(r"(\d{2})-(\d{2})-(\d{2})", slug)
        if len(dates) < 2:
            continue
        try:
            date_from = dt.date(2000 + int(dates[0][2]), int(dates[0][1]), int(dates[0][0]))
            date_to = dt.date(2000 + int(dates[1][2]), int(dates[1][1]), int(dates[1][0]))
        except ValueError:
            continue
        if date_to < dt.date.today():
            continue
        store = parts[-3]
        items.append(
            Candidate(
                source="lovesales",
                source_id=slug,
                url=f"https://lovesales.by/magaziny/{store}/{slug}/1",
                title=store.replace("-", " ").title(),
                city=NATIONWIDE,
                category="shops" if store in LOVESALES_SHOPS else "food",
                place_name=store,
                discount="листовка",
                valid_until=date_to.isoformat(),
            )
        )
    return items


def enrich_lovesales(candidate: Candidate) -> Candidate:
    try:
        html = get(candidate.url)
    except (urllib.error.URLError, TimeoutError, OSError):
        candidate.photos = [COVER]
        return candidate
    title = meta(html, "og:title") or candidate.title
    candidate.title = re.sub(r"\.\s*Проверь!?$", "", title).strip()
    candidate.description = meta(html, "og:description")
    og_image = meta(html, "og:image")
    folder = og_image.rsplit("/", 1)[0] if "/" in og_image else ""
    pages: list[str] = []
    if folder:
        pages = sorted(
            set(re.findall(rf"{re.escape(folder)}/image\d+\.(?:webp|jpg)", html)),
            key=lambda url: int(re.search(r"image(\d+)", url).group(1)),
        )
    best: dict[str, str] = {}
    for url in pages:
        stem = url.rsplit(".", 1)[0]
        if stem not in best or url.endswith(".webp"):
            best[stem] = url
    candidate.photos = [best[stem] for stem in sorted(best, key=lambda value: int(re.search(r"image(\d+)", value).group(1)))][:24] or [cover_or_logo(og_image)]
    place = re.search(r"каталог\s+(.+?)(?:\s*[-]|$)", candidate.title, re.I)
    if place:
        candidate.place_name = place.group(1).strip()
    return candidate


ENRICHERS: dict[str, Callable[[Candidate], Candidate]] = {
    "hotskidki": enrich_rss,
    "reklamnyeigry": enrich_rss,
    "skidy": enrich_skidy,
    "lovesales": enrich_lovesales,
}


def collect(sources: Iterable[str]) -> list[Candidate]:
    result: list[Candidate] = []
    for source in sources:
        if source == "hotskidki":
            result += collect_rss("hotskidki", "https://hotskidki.by/feed/", category="food")
        elif source == "reklamnyeigry":
            result += collect_rss("reklamnyeigry", "https://reklamnyeigry.by/feed/", category="food")
        elif source == "skidy":
            result += collect_skidy()
        elif source == "lovesales":
            result += collect_lovesales()
    return result


def enrich(candidate: Candidate) -> Candidate:
    enrich_fn = ENRICHERS.get(candidate.source)
    if enrich_fn:
        return enrich_fn(candidate)
    candidate.photos = candidate.photos or [COVER]
    return candidate


def to_row(candidate: Candidate) -> dict:
    title = (candidate.title or "Акция")[:120]
    description = (candidate.description or f"Акция «{candidate.place_name or title}».")[:2000]
    return {
        "title": title,
        "description": description,
        "city": candidate.city or NATIONWIDE,
        "category": candidate.category or "services",
        "place_name": (candidate.place_name or "")[:80] or None,
        "discount": (candidate.discount or "")[:60] or None,
        "valid_until": candidate.valid_until,
        "photos": candidate.photos or [COVER],
        "source": candidate.source,
        "source_id": candidate.source_id,
        "source_url": candidate.url,
        "is_active": True,
    }
