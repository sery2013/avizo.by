"""Описания объявлений: свой текст из полей + необязательная причёска через OpenRouter.

Текст собирается из структурированных полей (комнаты, метраж, цена, район) - он
уникален по определению и не повторяет формулировки площадок-доноров. LLM только
причёсывает черновик, а перед записью проверяется, что все числа и город остались
на месте: если модель что-то потеряла или придумала, берём черновик как есть.
"""

import argparse
import hashlib
from datetime import datetime, timedelta, timezone
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

from autoparser import SUPABASE_KEY, SUPABASE_URL, Supabase, log, load_settings, to_float, to_int  # noqa: E402

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
SITE_URL = os.environ.get("SITE_URL", "https://avizo.by").rstrip("/")
TABLES = ("apartments", "services", "local_deals")
# обрабатываем только свежие объявления: старое не трогаем
NEW_HOURS = int(os.environ.get("DESCRIBE_HOURS", "24"))

UNIT_TEXT = {
    "apartments": {"month": "в месяц", "day": "в сутки", "total": "итого"},
    "services": {"hour": "за час", "m2": "за м²", "job": "за работу", "visit": "за выезд", "day": "за смену"},
}
DEAL_TEXT = {"sale": "продажа", "rent_daily": "посуточно", "rent_long": "на длительный срок"}
CITY_IN = {
    "Минск": "Минске",
    "Гомель": "Гомеле",
    "Гродно": "Гродно",
    "Брест": "Бресте",
    "Витебск": "Витебске",
    "Могилёв": "Могилёве",
    "Бобруйск": "Бобруйске",
    "Барановичи": "Барановичах",
    "Борисов": "Борисове",
    "Пинск": "Пинске",
    "Орша": "Орше",
    "Мозырь": "Мозыре",
}
ALL_CITIES = "Вся Беларусь"


CITY_FIXED = {
    "Молодечно": "Молодечно",
    "Жодино": "Жодино",
    "Дубровно": "Дубровно",
    "Иваново": "Иваново",
    "Круглое": "Круглом",
    "Белоозёрск": "Белоозёрске",
}


def city_prepositional(name: str) -> str:
    """Предложный падеж для названий населённых пунктов Беларуси.

    Названий больше трёх тысяч, словаря нет, поэтому работаем по окончаниям:
    «Слуцк» → «Слуцке», «Лида» → «Лиде», «Барановичи» → «Барановичах».
    """
    if name in CITY_FIXED:
        return CITY_FIXED[name]
    for ending, replacement in (
        ("ичи", "ичах"),
        ("ицы", "ицах"),
        ("ица", "ице"),
        ("аны", "анах"),
        ("яны", "янах"),
        ("ены", "енах"),
        ("цы", "цах"),
        ("ец", "це"),
        ("ский", "ском"),
        ("цкий", "цком"),
    ):
        if name.endswith(ending):
            return name[: -len(ending)] + replacement
    if name.endswith(("а", "я")):
        return name[:-1] + "е"
    if name.endswith("ь"):
        return name[:-1] + "е"
    if name.endswith(("й",)):
        return name[:-1] + "е"
    if name.endswith(("о", "е", "э", "у", "ю", "и", "ы")):
        return name
    return name + "е"


def city_in(city: str | None) -> str:
    """'в Минске', 'по всей Беларуси' - для фраз внутри описания."""
    if not city:
        return ""
    if city == ALL_CITIES:
        return "по всей Беларуси"
    return f"в {CITY_IN.get(city) or city_prepositional(city)}"


def experience_text(years: int) -> str:
    if years % 10 == 1 and years % 100 != 11:
        word = "год"
    elif 2 <= years % 10 <= 4 and not 12 <= years % 100 <= 14:
        word = "года"
    else:
        word = "лет"
    return f"опыт работы {years} {word}"

SYSTEM_PROMPT = (
    "Ты редактор доски объявлений Avizo BY. Сделай естественный рерайт всего черновика своими словами, "
    "живым русским языком, без канцелярита и без воды. Жёсткие правила: сохрани смысл оригинала целиком, "
    "все условия, ВСЕ числа (цена, метраж, этаж, комнаты, стаж, скидка), адреса, районы и название города "
    "в точности; ничего не сокращай и не выбрасывай: если в черновике много деталей, описание будет длиннее; "
    "не добавляй фактов, которых нет в черновике; не упоминай другие сайты и площадки; не добавляй условий, "
    "гарантий, скидок и обещаний, которых нет в черновике или заголовке; не пиши заголовок и маркеры списка; "
    "длина от 300 символов, до 1500 символов при подробном оригинале, 3-6 предложений. "
    "Первое предложение каждый раз строй по-новому (подсказку с чего начать дают в поле start_with), "
    "и никогда не открывай текст формулами «по адресу», «Предлагаем Вашему вниманию», "
    "«Вашему вниманию предлагается»: адрес и характеристики вплетай в живую фразу. "
    "Верни только текст описания."
)

OPENING_HINTS = (
    "начни с типа объекта и его параметров",
    "начни с адреса или района",
    "начни с цены",
    "начни с планировки и площади",
    "начни с этажа и дома",
    "начни с того, для кого подойдёт объект, без выдуманных обещаний",
)


def _seed(row: dict[str, Any]) -> int:
    key = str(row.get("id") or row.get("source_id") or row.get("title") or "")
    return int(hashlib.md5(key.encode("utf-8")).hexdigest()[:8], 16)


def _money(value: float | None) -> str:
    if value is None:
        return ""
    return f"{int(round(value)):,}".replace(",", " ") + " BYN"


def _pick(options: list[str], seed: int) -> str:
    return options[seed % len(options)]


def apartment_text(row: dict[str, Any]) -> str:
    seed = _seed(row)
    rooms = to_int(row.get("rooms"))
    area = to_float(row.get("area"))
    floor = to_int(row.get("floor"))
    total_floors = to_int(row.get("total_floors"))
    price = to_float(row.get("price"))
    unit = UNIT_TEXT["apartments"].get(row.get("price_unit") or "month", "в месяц")
    deal = DEAL_TEXT.get(row.get("deal_type") or "", "")

    parts: list[str] = []
    if row.get("property_type") == "house":
        head = "Дом" if not rooms else f"Дом, {rooms} комн."
    elif rooms:
        head = f"{rooms}-комнатная квартира"
    else:
        head = "Квартира"
    details = []
    if area:
        details.append(f"{area:g} м²")
    if floor and total_floors:
        details.append(f"{floor}/{total_floors} этаж")
    elif floor:
        details.append(f"{floor} этаж")
    parts.append(_pick([head, f"{head} {city_in(row.get('city'))}".strip()], seed))
    if details:
        parts.append(", ".join(details))

    first = ", ".join(parts) + "."
    where = []
    if row.get("district"):
        where.append(str(row["district"]))
    if row.get("address"):
        where.append(str(row["address"]))
    where_text = _pick(
        [f"Адрес: {', '.join(where)}.", f"Расположение: {', '.join(where)}."],
        seed,
    ) if where else ""

    money = _money(price)
    price_text = _pick(
        [f"Цена {money} {unit}.", f"Стоимость {money} {unit}.", f"{money} {unit}."],
        seed,
    ) if money else ""

    closing = {
        "sale": [
            "Подробности продажи и порядок показа уточняйте у автора объявления.",
            "Условия сделки и просмотр обсуждаются напрямую с продавцом.",
        ],
        "rent_daily": [
            "Свободные даты и условия заселения уточняйте у автора объявления.",
            "Подробности посуточной аренды уточняйте по контактам из объявления.",
        ],
        "rent_long": [
            "Срок аренды и условия проживания уточняйте у автора объявления.",
            "Подробности долгосрочной аренды обсуждаются напрямую с арендодателем.",
        ],
    }.get(row.get("deal_type") or "", ["Подробности у автора объявления."])
    tail = _pick(closing, seed)

    return " ".join(piece for piece in (first, where_text, price_text, tail) if piece)


def service_text(row: dict[str, Any]) -> str:
    seed = _seed(row)
    experience = to_int(row.get("experience_years"))
    price = to_float(row.get("price_from"))
    unit = UNIT_TEXT["services"].get(row.get("price_unit") or "job", "за работу")

    head = _pick([f"Частный специалист {city_in(row.get('city'))}", f"Услуги специалиста {city_in(row.get('city'))}"], seed).strip()
    if experience:
        head += f", {experience_text(experience)}"
    first = head + "."

    money = _money(price)
    price_text = f"{_pick(['Цены от', 'Стоимость от'], seed)} {money} {unit}." if money else ""

    place = f"Работа по адресу: {row['address']}." if row.get("address") else ""

    tail = _pick(
        [
            "Связаться можно по телефону или в мессенджере из объявления.",
            "Район выезда и стоимость уточняйте при обращении по контактам из объявления.",
            "Подробности и удобное время обсуждаются напрямую с автором объявления.",
        ],
        seed,
    )
    return " ".join(piece for piece in (first, price_text, place, tail) if piece)


def deal_text(row: dict[str, Any]) -> str:
    seed = _seed(row)
    discount = (row.get("discount") or "").strip()
    place = (row.get("place_name") or "").strip()
    head = _pick([f"Акция {city_in(row.get('city'))}", f"Скидки {city_in(row.get('city'))}"], seed).strip()
    if place:
        head += f": {place}"
    first = head + "."
    looks_like_discount = bool(re.search(r"\d|%|скидк|выгод", discount, re.I))
    if discount and looks_like_discount:
        first += f" {_pick(['Скидка', 'Выгода', 'Предложение'], seed)} {discount}."
    if row.get("address"):
        first += f" Адрес: {row['address']}."
    tail = _pick(
        [
            "Условия и сроки уточняйте у организатора акции.",
            "Подробности участия уточняйте у организатора.",
        ],
        seed,
    )
    return f"{first} {tail}"


def build_text(table: str, row: dict[str, Any]) -> str:
    if table == "apartments":
        return apartment_text(row)
    if table == "services":
        return service_text(row)
    return deal_text(row)


def _flat(text: str) -> str:
    return re.sub(r"[\s\u00a0]", "", text or "").replace(",", ".")


def fact_tokens(table: str, row: dict[str, Any]) -> list[str]:
    fields = {
        "apartments": ("price", "area", "rooms", "floor", "total_floors"),
        "services": ("price_from", "experience_years"),
        "local_deals": (),
    }[table]
    tokens: list[str] = []
    for field in fields:
        value = to_float(row.get(field))
        if value:
            tokens.append(f"{value:g}")
    return tokens


def facts_preserved(table: str, row: dict[str, Any], text: str) -> bool:
    flat = _flat(text)
    if any(token not in flat for token in fact_tokens(table, row)):
        return False
    city = row.get("city")
    if city == ALL_CITIES:
        if "Беларуси" not in (text or "") and ALL_CITIES not in (text or ""):
            return False
    elif city and city not in (text or "") and CITY_IN.get(city, city) not in (text or ""):
        return False
    return "http" not in (text or "").lower()


def llm_polish(settings: Any, session: requests.Session, table: str, row: dict[str, Any], draft: str) -> str | None:
    if not settings.openrouter_api_key:
        return None
    # вторая попытка при temperature 0: если модель потеряла число, просим аккуратнее
    for temperature in (0.4, 0.0):
        payload = {
            "model": settings.openrouter_model,
            "temperature": temperature,
            "max_tokens": 1600,
            "reasoning": {"effort": "none"},
            "include_reasoning": False,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": json.dumps(
                        {
                            "section": {
                                "apartments": "недвижимость",
                                "services": "услуги",
                                "local_deals": "акции",
                            }[table],
                            "city": row.get("city"),
                            "title": row.get("title"),
                            "draft": draft,
                            "start_with": OPENING_HINTS[_seed(row) % len(OPENING_HINTS)],
                        },
                        ensure_ascii=False,
                    ),
                },
            ],
        }
        try:
            response = session.post(
                OPENROUTER_URL,
                data=json.dumps(payload),
                headers={
                    "Authorization": f"Bearer {settings.openrouter_api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": f"{SITE_URL}/",
                    "X-Title": "Avizo BY descriptions",
                },
                timeout=60,
            )
            text = response.json()["choices"][0]["message"]["content"]
        except (requests.RequestException, KeyError, IndexError, ValueError) as error:
            log(f"describe: OpenRouter не ответил ({error})")
            continue
        text = re.sub(r"\s+", " ", str(text or "")).strip().strip('"')
        if not 80 <= len(text) <= 3500:
            continue
        if not facts_preserved(table, row, text):
            log("describe: модель потеряла факты, пробую ещё раз")
            continue
        return text
    return None


def describe(
    table: str, row: dict[str, Any], settings: Any, session: requests.Session, use_llm: bool = True
) -> tuple[str, str]:
    draft = build_text(table, row)
    if use_llm:
        polished = llm_polish(settings, session, table, row, draft)
        if polished:
            return polished, "llm"
    return draft, "template"


def backfill(
    sb: Supabase,
    settings: Any,
    session: requests.Session,
    limit: int = 20,
    tables: tuple[str, ...] = TABLES,
    use_llm: bool = True,
    dry_run: bool = False,
) -> dict[str, int]:
    stats = {"updated": 0, "template": 0, "llm": 0, "skipped": 0}
    if limit <= 0:
        return stats
    for table in tables:
        try:
            rows = sb.get(
                table,
                {
                    "select": "*",
                    "source": "not.is.null",
                    "is_active": "eq.true",
                    "description_origin": "is.null",
                    "created_at": f"gte.{(datetime.now(timezone.utc) - timedelta(hours=NEW_HOURS)).isoformat()}",
                    "order": "created_at.desc",
                    "limit": str(limit),
                },
            )
        except Exception as error:  # noqa: BLE001
            log(f"describe: {table} недоступен ({error})")
            continue
        for row in rows:
            text, origin = describe(table, row, settings, session, use_llm)
            if not text:
                stats["skipped"] += 1
                continue
            stats[origin] = stats.get(origin, 0) + 1
            if dry_run:
                log(f"describe[{table}] {row.get('title', '')[:50]}: {text[:160]}")
                continue
            sb.patch(table, {"id": f"eq.{row['id']}"}, {"description": text, "description_origin": origin})
            stats["updated"] += 1
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Генерация описаний объявлений")
    parser.add_argument("--limit", type=int, default=20, help="сколько объявлений обработать на таблицу")
    parser.add_argument("--table", choices=TABLES, action="append", help="только указанные таблицы")
    parser.add_argument("--no-llm", action="store_true", help="только свой шаблон, без OpenRouter")
    parser.add_argument("--dry-run", action="store_true", help="ничего не записывать, только показать")
    args = parser.parse_args(argv)

    sb = Supabase(SUPABASE_URL, SUPABASE_KEY)
    settings = load_settings(sb)
    session = requests.Session()
    stats = backfill(
        sb,
        settings,
        session,
        limit=args.limit,
        tables=tuple(args.table) if args.table else TABLES,
        use_llm=not args.no_llm,
        dry_run=args.dry_run,
    )
    log(f"describe: {stats}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
