#!/usr/bin/env python3
"""Avizo BY - autoparser of fresh listings from open Belarusian sources.

Pipeline: collect (Onliner / Realt / GoHome / Telegram / VK / Anika / VNE) -> classify with an LLM
through OpenRouter -> dedupe by (source, source_id) and phone -> upsert into Supabase
-> drop stale imported rows.

Run locally:
    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python scripts/autoparser.py --dry-run --limit 5
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import random
import re
import socket
from pathlib import Path
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Iterable
from urllib.parse import quote, urlencode, urlparse

import requests

SUPABASE_URL = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
)
FRESH_HOURS = 12
TEXT_SOURCES = {"telegram", "vk"}
# Публикуем только объявления с контактами: карточки без телефона/Telegram/Viber не берём.
CONTACTLESS_SOURCES: set[str] = set()
USD_BYN_FALLBACK = 3.0
NBRB_USD_URL = "https://api.nbrb.by/exrates/rates/USD"

# Объявления держим минимум три месяца независимо от просмотров: трафик ещё
# небольшой, а каталог нужен и людям, и поиску. Снятые с площадок отсекает
# verify_links по мёртвой ссылке, а не счётчик просмотров.
APARTMENT_TTL_DAYS = 180
APARTMENT_UNVIEWED_TTL_DAYS = 90
SERVICE_TTL_DAYS = 180
SERVICE_UNVIEWED_TTL_DAYS = 90
DISABLED_SOURCES = {"kufar": "площадка не отдаёт контакты - объявления не публикуются"}
RESERVED_SOURCES = ("anika", "vne", "weekend", "posutki", "praca", "doska", "ibiz")
CITY_SOFT_SHARE = 0.3
CITY_HARD_SHARE = 0.4
TEXT_HEAD_CAP = 15
# логотипы и заглушки площадок попадают в галерею как обычные фото
JUNK_PHOTO_MARKERS = (
    "/logo/",
    "logo_",
    "/avatar/",
    "watermark",
    "no-photo",
    "no_photo",
    "placeholder",
    "stub-",
    "/w:32/h:32/",
    "directus.onliner.by/assets",
)


def is_junk_photo(url: str) -> bool:
    name = url.split("?")[0].lower()
    return any(marker in name for marker in JUNK_PHOTO_MARKERS)
RESERVED_PER_SOURCE = 12
RESERVED_SLOTS = {"praca": 2}
SITE_URL = os.environ.get("SITE_URL", "https://avizo.by").rstrip("/")
TELEGRAM_POST_LIMIT = 8
VK_POST_LIMIT = 3
VK_POST_PAUSE = (45, 90)
VK_DAILY_LIMIT = 20
VK_MIN_GAP_MINUTES = 30
MIN_RUN_GAP_HOURS = float(os.environ.get("PARSER_MIN_GAP_HOURS", "3.5"))
VERIFY_PER_TABLE = 500
VERIFY_BUDGET_SECONDS = 600
ARCHIVE_TTL_DAYS = 365
PRICE_HISTORY_TTL_DAYS = 180
ANALYTICS_TTL_DAYS = 180
INDEXING_QUEUE_TTL_DAYS = 14
VERIFY_TIMEOUT = 10
DEAD_MARKERS = (
    "объявление снято",
    "снято с публикации",
    "объявление не найдено",
    "объявление удалено",
    "объявление больше не доступно",
)
MAX_PHOTOS = 8
PARSER_EMAIL = "parser@citypulse.by"

DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash"
MODELS = [
    "deepseek/deepseek-v4.1-flash",
    "deepseek/deepseek-chat",
    "deepseek/deepseek-r1",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
    "qwen/qwen-2.5-72b-instruct",
]

REPAIR_CATEGORIES = [
    "remont",
    "santehnika",
    "elektrika",
    "stroyka",
    "mebel",
    "plitka",
    "okna",
    "kondicionery",
]
OTHER_CATEGORIES = ["auto", "beauty", "cargo", "tutors", "cleaning", "pets", "events", "other"]
DEAL_CATEGORIES = ["food", "beauty", "fitness", "shops", "kids", "services"]

COVERS = {
    "apartment": "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=70",
    "repair": "https://images.unsplash.com/photo-1503387762-592deb58ef4e?w=1200&q=70",
    "service": "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=1200&q=70",
    "deal": "https://images.unsplash.com/photo-1607083206968-13611e3d76db?w=1200&q=70",
}


@dataclass(frozen=True)
class City:
    name: str
    lat: float
    lon: float
    dlat: float = 0.10
    dlon: float = 0.14


CITIES: dict[str, City] = {
    "Минск": City("Минск", 53.9006, 27.559, 0.13, 0.19),
    "Гродно": City("Гродно", 53.6667, 23.8333),
    "Брест": City("Брест", 52.0976, 23.7341),
    "Витебск": City("Витебск", 55.1904, 30.2049),
    "Гомель": City("Гомель", 52.4345, 30.9754),
    "Могилёв": City("Могилёв", 53.9007, 30.3319),
    "Барановичи": City("Барановичи", 53.1327, 26.0139, 0.07, 0.1),
    "Бобруйск": City("Бобруйск", 53.1384, 29.2214, 0.07, 0.1),
    "Пинск": City("Пинск", 52.1116, 26.1039, 0.07, 0.1),
    "Лида": City("Лида", 53.8833, 25.2997, 0.07, 0.1),
    "Солигорск": City("Солигорск", 52.7898, 27.5358, 0.07, 0.1),
    "Новополоцк": City("Новополоцк", 55.5318, 28.6572, 0.06, 0.09),
    "Орша": City("Орша", 54.5081, 30.4175, 0.07, 0.1),
    "Мозырь": City("Мозырь", 52.0495, 29.2456, 0.07, 0.1),
    "Полоцк": City("Полоцк", 55.4695, 28.7636, 0.05, 0.08),
    "Жлобин": City("Жлобин", 52.912, 30.0409, 0.05, 0.08),
    "Речица": City("Речица", 52.3543, 30.4048, 0.05, 0.08),
    "Борисов": City("Борисов", 54.2466, 28.4625, 0.05, 0.08),
    "Жодино": City("Жодино", 54.1056, 28.3681, 0.05, 0.08),
    "Молодечно": City("Молодечно", 54.3075, 26.8489, 0.05, 0.08),
    "Слуцк": City("Слуцк", 53.0212, 27.554, 0.05, 0.08),
    "Смолевичи": City("Смолевичи", 54.0446, 28.0856, 0.05, 0.08),
    "Дзержинск": City("Дзержинск", 53.6794, 27.1361, 0.05, 0.08),
    "Фаниполь": City("Фаниполь", 53.7524, 27.3336, 0.05, 0.08),
    "Светлогорск": City("Светлогорск", 52.6366, 29.7404, 0.05, 0.08),
    "Слоним": City("Слоним", 53.0991, 25.304, 0.05, 0.08),
    "Кобрин": City("Кобрин", 52.1983, 24.3403, 0.05, 0.08),
    "Осиповичи": City("Осиповичи", 53.3214, 28.6385, 0.05, 0.08),
    "Рогачёв": City("Рогачёв", 53.0871, 30.054, 0.05, 0.08),
    "Пружаны": City("Пружаны", 52.5606, 24.4626, 0.05, 0.08),
    "Несвиж": City("Несвиж", 53.2262, 26.6804, 0.05, 0.08),
    "Калинковичи": City("Калинковичи", 52.1297, 29.3376, 0.05, 0.08),
    "Берёза": City("Берёза", 52.5222, 24.969, 0.05, 0.08),
    "Жабинка": City("Жабинка", 52.1955, 24.0153, 0.05, 0.08),
    "Новолукомль": City("Новолукомль", 54.6511, 29.1343, 0.05, 0.08),
    "Островец": City("Островец", 54.6118, 25.9618, 0.05, 0.08),
    "Ивацевичи": City("Ивацевичи", 52.7082, 25.3469, 0.05, 0.08),
    "Микашевичи": City("Микашевичи", 52.2218, 27.4633, 0.05, 0.08),
    "Сморгонь": City("Сморгонь", 54.4763, 26.4235, 0.05, 0.08),
    "Марьина Горка": City("Марьина Горка", 53.5176, 28.1446, 0.05, 0.08),
    "Малорита": City("Малорита", 51.7895, 24.0789, 0.05, 0.08),
    "Миоры": City("Миоры", 55.6222, 27.6154, 0.05, 0.08),
    "Кричев": City("Кричев", 53.6952, 31.7066, 0.05, 0.08),
    "Петриков": City("Петриков", 52.1217, 28.4796, 0.05, 0.08),
    "Костюковичи": City("Костюковичи", 53.3576, 32.0433, 0.05, 0.08),
    "Лунинец": City("Лунинец", 52.2463, 26.8461, 0.05, 0.08),
    "Каменец": City("Каменец", 52.3976, 23.826, 0.05, 0.08),
    "Житковичи": City("Житковичи", 52.2041, 27.8711, 0.05, 0.08),
    "Лельчицы": City("Лельчицы", 51.7888, 28.3228, 0.05, 0.08),
    "Мосты": City("Мосты", 53.421, 24.5504, 0.05, 0.08),
    "Поставы": City("Поставы", 55.1211, 26.8232, 0.05, 0.08),
    "Горки": City("Горки", 54.2895, 30.9811, 0.05, 0.08),
    "Глубокое": City("Глубокое", 55.1387, 27.6667, 0.05, 0.08),
    "Узда": City("Узда", 53.4628, 27.196, 0.05, 0.08),
    "Столин": City("Столин", 51.9026, 26.8587, 0.05, 0.08),
    "Ганцевичи": City("Ганцевичи", 52.7623, 26.4271, 0.05, 0.08),
    "Сенно": City("Сенно", 54.8168, 29.6993, 0.05, 0.08),
    "Верхнедвинск": City("Верхнедвинск", 55.7631, 27.9385, 0.05, 0.08),
    "Скидель": City("Скидель", 53.5744, 24.2022, 0.05, 0.08),
    "Мядель": City("Мядель", 54.8889, 26.9141, 0.05, 0.08),
    "Старые Дороги": City("Старые Дороги", 53.0381, 28.2577, 0.05, 0.08),
    "Шклов": City("Шклов", 54.2022, 30.2964, 0.05, 0.08),
    "Лепель": City("Лепель", 54.8802, 28.7209, 0.05, 0.08),
    "Буда-Кошелёво": City("Буда-Кошелёво", 52.7169, 30.5679, 0.05, 0.08),
    "Воложин": City("Воложин", 54.0888, 26.5257, 0.05, 0.08),
    "Чечерск": City("Чечерск", 52.9193, 30.9171, 0.05, 0.08),
    "Новогрудок": City("Новогрудок", 53.5942, 25.8216, 0.05, 0.08),
    "Иваново": City("Иваново", 52.1459, 25.5327, 0.05, 0.08),
    "Браслав": City("Браслав", 55.6468, 27.033, 0.05, 0.08),
    "Докшицы": City("Докшицы", 54.8869, 27.7633, 0.05, 0.08),
    "Ельск": City("Ельск", 51.8063, 29.152, 0.05, 0.08),
    "Брагин": City("Брагин", 51.7807, 30.275, 0.05, 0.08),
    "Червень": City("Червень", 53.7106, 28.4138, 0.05, 0.08),
    "Копыль": City("Копыль", 53.1514, 27.0907, 0.05, 0.08),
    "Городок": City("Городок", 55.4619, 29.9819, 0.05, 0.08),
    "Щучин": City("Щучин", 53.6113, 24.743, 0.05, 0.08),
    "Дрогичин": City("Дрогичин", 52.1858, 25.1599, 0.05, 0.08),
    "Зельва": City("Зельва", 53.148, 24.8144, 0.05, 0.08),
    "Клецк": City("Клецк", 53.0661, 26.633, 0.05, 0.08),
    "Крупки": City("Крупки", 54.3172, 29.1399, 0.05, 0.08),
    "Заславль": City("Заславль", 54.0102, 27.2656, 0.05, 0.08),
    "Славгород": City("Славгород", 53.4462, 31.0055, 0.05, 0.08),
    "Белоозёрск": City("Белоозёрск", 52.4685, 25.178, 0.05, 0.08),
    "Березино": City("Березино", 53.8327, 28.9848, 0.05, 0.08),
    "Быхов": City("Быхов", 53.518, 30.2443, 0.05, 0.08),
    "Чашники": City("Чашники", 54.857, 29.1599, 0.05, 0.08),
    "Бешенковичи": City("Бешенковичи", 55.0407, 29.4836, 0.05, 0.08),
    "Лоев": City("Лоев", 51.9369, 30.775, 0.05, 0.08),
    "Кореличи": City("Кореличи", 53.5706, 26.1392, 0.05, 0.08),
    "Чаусы": City("Чаусы", 53.8053, 30.9601, 0.05, 0.08),
    "Мстиславль": City("Мстиславль", 54.0199, 31.7258, 0.05, 0.08),
    "Глуск": City("Глуск", 52.899, 28.6856, 0.05, 0.08),
    "Чериков": City("Чериков", 53.5698, 31.3805, 0.05, 0.08),
    "Коссово": City("Коссово", 52.7579, 25.144, 0.05, 0.08),
    "Барань": City("Барань", 54.4825, 30.3187, 0.05, 0.08),
    "Толочин": City("Толочин", 54.4098, 29.6938, 0.05, 0.08),
    "Лиозно": City("Лиозно", 55.0232, 30.7957, 0.05, 0.08),
    "Плещеницы": City("Плещеницы", 54.4187, 27.8053, 0.05, 0.08),
    "Белыничи": City("Белыничи", 53.9982, 29.71, 0.05, 0.08),
    "Шарковщина": City("Шарковщина", 55.3615, 27.4719, 0.05, 0.08),
    "Ушачи": City("Ушачи", 55.179, 28.6172, 0.05, 0.08),
    "Россоны": City("Россоны", 55.9036, 28.8139, 0.05, 0.08),
    "Мир": City("Мир", 53.1711, 25.9347, 0.05, 0.08),
    "Смиловичи": City("Смиловичи", 53.7565, 28.0104, 0.05, 0.08),
    "Дрибин": City("Дрибин", 54.1183, 31.0918, 0.05, 0.08),
}

# Города, для которых работает Onliner: у него покрыты только крупные.
ONLINER_CITIES = frozenset(
    {"Минск", "Гомель", "Гродно", "Брест", "Витебск", "Могилёв", "Барановичи", "Бобруйск", "Пинск", "Лида",
     "Солигорск", "Новополоцк", "Орша", "Мозырь"}
)

CITY_ALIASES = {
    "baran": "Барань",
    "beloozersk": "Белоозёрск",
    "belynichi": "Белыничи",
    "bereza": "Берёза",
    "berezino": "Березино",
    "beshenkovichi": "Бешенковичи",
    "borisov": "Борисов",
    "bragin": "Брагин",
    "braslav": "Браслав",
    "buda-koshelevo": "Буда-Кошелёво",
    "byhov": "Быхов",
    "chashniki": "Чашники",
    "chausy": "Чаусы",
    "chechersk": "Чечерск",
    "cherikov": "Чериков",
    "cherven": "Червень",
    "dokshicy": "Докшицы",
    "dribin": "Дрибин",
    "drogichin": "Дрогичин",
    "dzerzhinsk": "Дзержинск",
    "elsk": "Ельск",
    "fanipol": "Фаниполь",
    "gancevichi": "Ганцевичи",
    "glubokoe": "Глубокое",
    "glusk": "Глуск",
    "gorki": "Горки",
    "gorodok": "Городок",
    "ivacevichi": "Ивацевичи",
    "ivanovo": "Иваново",
    "kalinkovichi": "Калинковичи",
    "kamenec": "Каменец",
    "kleck": "Клецк",
    "kobrin": "Кобрин",
    "kopyl": "Копыль",
    "korelichi": "Кореличи",
    "kossovo": "Коссово",
    "kostyukovichi": "Костюковичи",
    "krichev": "Кричев",
    "krupki": "Крупки",
    "lelchicy": "Лельчицы",
    "lepel": "Лепель",
    "liozno": "Лиозно",
    "loev": "Лоев",
    "luninec": "Лунинец",
    "malorita": "Малорита",
    "marina-gorka": "Марьина Горка",
    "mikashevichi": "Микашевичи",
    "miory": "Миоры",
    "mir": "Мир",
    "molodechno": "Молодечно",
    "mosty": "Мосты",
    "mstislavl": "Мстиславль",
    "myadel": "Мядель",
    "nesvizh": "Несвиж",
    "novogrudok": "Новогрудок",
    "novolukoml": "Новолукомль",
    "osipovichi": "Осиповичи",
    "ostrovec": "Островец",
    "petrikov": "Петриков",
    "pleschenicy": "Плещеницы",
    "polock": "Полоцк",
    "postavy": "Поставы",
    "pruzhany": "Пружаны",
    "rechica": "Речица",
    "rogachev": "Рогачёв",
    "rossony": "Россоны",
    "schuchin": "Щучин",
    "senno": "Сенно",
    "sharkovschina": "Шарковщина",
    "shklov": "Шклов",
    "skidel": "Скидель",
    "slavgorod": "Славгород",
    "slonim": "Слоним",
    "sluck": "Слуцк",
    "smilovichi": "Смиловичи",
    "smolevichi": "Смолевичи",
    "smorgon": "Сморгонь",
    "starye-dorogi": "Старые Дороги",
    "stolin": "Столин",
    "svetlogorsk": "Светлогорск",
    "tolochin": "Толочин",
    "ushachi": "Ушачи",
    "uzda": "Узда",
    "verhnedvinsk": "Верхнедвинск",
    "volozhin": "Воложин",
    "zaslavl": "Заславль",
    "zelva": "Зельва",
    "zhabinka": "Жабинка",
    "zhitkovichi": "Житковичи",
    "zhlobin": "Жлобин",
    "zhodino": "Жодино",
    "барановичи": "Барановичи",
    "барань": "Барань",
    "белоозерск": "Белоозёрск",
    "белоозёрск": "Белоозёрск",
    "белыничи": "Белыничи",
    "береза": "Берёза",
    "березино": "Березино",
    "берёза": "Берёза",
    "бешенковичи": "Бешенковичи",
    "бобруйск": "Бобруйск",
    "борисов": "Борисов",
    "брагин": "Брагин",
    "браслав": "Браслав",
    "брест": "Брест",
    "буда-кошелево": "Буда-Кошелёво",
    "буда-кошелёво": "Буда-Кошелёво",
    "быхов": "Быхов",
    "верхнедвинск": "Верхнедвинск",
    "витебск": "Витебск",
    "воложин": "Воложин",
    "ганцевичи": "Ганцевичи",
    "глубокое": "Глубокое",
    "глуск": "Глуск",
    "гомель": "Гомель",
    "горки": "Горки",
    "городок": "Городок",
    "гродно": "Гродно",
    "дзержинск": "Дзержинск",
    "докшицы": "Докшицы",
    "дрибин": "Дрибин",
    "дрогичин": "Дрогичин",
    "ельск": "Ельск",
    "жабинка": "Жабинка",
    "житковичи": "Житковичи",
    "жлобин": "Жлобин",
    "жодино": "Жодино",
    "заславль": "Заславль",
    "зельва": "Зельва",
    "иваново": "Иваново",
    "ивацевичи": "Ивацевичи",
    "калинковичи": "Калинковичи",
    "каменец": "Каменец",
    "клецк": "Клецк",
    "кобрин": "Кобрин",
    "копыль": "Копыль",
    "кореличи": "Кореличи",
    "коссово": "Коссово",
    "костюковичи": "Костюковичи",
    "кричев": "Кричев",
    "крупки": "Крупки",
    "лельчицы": "Лельчицы",
    "лепель": "Лепель",
    "лида": "Лида",
    "лиозно": "Лиозно",
    "лоев": "Лоев",
    "лунинец": "Лунинец",
    "малорита": "Малорита",
    "марьина горка": "Марьина Горка",
    "микашевичи": "Микашевичи",
    "минск": "Минск",
    "миоры": "Миоры",
    "мир": "Мир",
    "могилев": "Могилёв",
    "могилёв": "Могилёв",
    "мозырь": "Мозырь",
    "молодечно": "Молодечно",
    "мосты": "Мосты",
    "мстиславль": "Мстиславль",
    "мядель": "Мядель",
    "несвиж": "Несвиж",
    "новогрудок": "Новогрудок",
    "новолукомль": "Новолукомль",
    "новополоцк": "Новополоцк",
    "орша": "Орша",
    "осиповичи": "Осиповичи",
    "островец": "Островец",
    "петриков": "Петриков",
    "пинск": "Пинск",
    "плещеницы": "Плещеницы",
    "полоцк": "Полоцк",
    "поставы": "Поставы",
    "пружаны": "Пружаны",
    "речица": "Речица",
    "рогачев": "Рогачёв",
    "рогачёв": "Рогачёв",
    "россоны": "Россоны",
    "светлогорск": "Светлогорск",
    "сенно": "Сенно",
    "скидель": "Скидель",
    "славгород": "Славгород",
    "слоним": "Слоним",
    "слуцк": "Слуцк",
    "смиловичи": "Смиловичи",
    "смолевичи": "Смолевичи",
    "сморгонь": "Сморгонь",
    "солигорск": "Солигорск",
    "старые дороги": "Старые Дороги",
    "столин": "Столин",
    "толочин": "Толочин",
    "узда": "Узда",
    "ушачи": "Ушачи",
    "фаниполь": "Фаниполь",
    "чаусы": "Чаусы",
    "чашники": "Чашники",
    "червень": "Червень",
    "чериков": "Чериков",
    "чечерск": "Чечерск",
    "шарковщина": "Шарковщина",
    "шклов": "Шклов",
    "щучин": "Щучин",
}

CITY_IN = {
    "Барановичи": "Барановичах",
    "Барань": "Баране",
    "Белоозёрск": "Белоозёрске",
    "Белыничи": "Белыничах",
    "Березино": "Березино",
    "Берёза": "Берёзе",
    "Бешенковичи": "Бешенковичах",
    "Бобруйск": "Бобруйске",
    "Борисов": "Борисове",
    "Брагин": "Брагине",
    "Браслав": "Браславе",
    "Брест": "Бресте",
    "Буда-Кошелёво": "Буда-Кошелёво",
    "Быхов": "Быхове",
    "Верхнедвинск": "Верхнедвинске",
    "Витебск": "Витебске",
    "Воложин": "Воложине",
    "Ганцевичи": "Ганцевичах",
    "Глубокое": "Глубокое",
    "Глуск": "Глуске",
    "Гомель": "Гомеле",
    "Горки": "Горках",
    "Городок": "Городоке",
    "Гродно": "Гродно",
    "Дзержинск": "Дзержинске",
    "Докшицы": "Докшицах",
    "Дрибин": "Дрибине",
    "Дрогичин": "Дрогичине",
    "Ельск": "Ельске",
    "Жабинка": "Жабинке",
    "Житковичи": "Житковичах",
    "Жлобин": "Жлобине",
    "Жодино": "Жодино",
    "Заславль": "Заславле",
    "Зельва": "Зельве",
    "Иваново": "Иваново",
    "Ивацевичи": "Ивацевичах",
    "Калинковичи": "Калинковичах",
    "Каменец": "Каменеце",
    "Клецк": "Клецке",
    "Кобрин": "Кобрине",
    "Копыль": "Копыле",
    "Кореличи": "Кореличах",
    "Коссово": "Коссово",
    "Костюковичи": "Костюковичах",
    "Кричев": "Кричеве",
    "Крупки": "Крупках",
    "Лельчицы": "Лельчицах",
    "Лепель": "Лепеле",
    "Лида": "Лиде",
    "Лиозно": "Лиозно",
    "Лоев": "Лоеве",
    "Лунинец": "Лунинеце",
    "Малорита": "Малорите",
    "Марьина Горка": "Марьина Горке",
    "Микашевичи": "Микашевичах",
    "Минск": "Минске",
    "Миоры": "Миорах",
    "Мир": "Мире",
    "Могилёв": "Могилёве",
    "Мозырь": "Мозыре",
    "Молодечно": "Молодечно",
    "Мосты": "Мостах",
    "Мстиславль": "Мстиславле",
    "Мядель": "Мяделе",
    "Несвиж": "Несвиже",
    "Новогрудок": "Новогрудке",
    "Новолукомль": "Новолукомле",
    "Новополоцк": "Новополоцке",
    "Орша": "Орше",
    "Осиповичи": "Осиповичах",
    "Островец": "Островце",
    "Петриков": "Петрикове",
    "Пинск": "Пинске",
    "Плещеницы": "Плещеницах",
    "Полоцк": "Полоцке",
    "Поставы": "Поставах",
    "Пружаны": "Пружанах",
    "Речица": "Речице",
    "Рогачёв": "Рогачёве",
    "Россоны": "Россонах",
    "Светлогорск": "Светлогорске",
    "Сенно": "Сенно",
    "Скидель": "Скиделе",
    "Славгород": "Славгороде",
    "Слоним": "Слониме",
    "Слуцк": "Слуцке",
    "Смиловичи": "Смиловичах",
    "Смолевичи": "Смолевичах",
    "Сморгонь": "Сморгоне",
    "Солигорск": "Солигорске",
    "Старые Дороги": "Старые Дорогах",
    "Столин": "Столине",
    "Толочин": "Толочине",
    "Узда": "Узде",
    "Ушачи": "Ушачах",
    "Фаниполь": "Фаниполе",
    "Чаусы": "Чаусах",
    "Чашники": "Чашниках",
    "Червень": "Червене",
    "Чериков": "Черикове",
    "Чечерск": "Чечерске",
    "Шарковщина": "Шарковщине",
    "Шклов": "Шклове",
    "Щучин": "Щучине",
}

REALTOR_MARKERS = (
    "агентств",
    "риэлтор",
    "риелтор",
    "комисси",
    "унп",
    "лицензи",
    "ооо",
    "чтуп",
    "подбор ",
    "база квартир",
    "много вариантов",
)
DEMAND_MARKERS = ("сниму", "снимем", "ищу квартиру", "ищу комнату", "снять квартиру", "кто сдаёт", "кто сдает")
DAILY_RENT_MARKERS = ("посуточно", "на сутки", "на ночь", "почасово", "на часы")

PHONE_RE = re.compile(r"(?:\+?375|80)\s*[\(\- ]?\s*(?:17|25|29|33|44)\s*[\)\- ]?\s*\d{3}[\- ]?\d{2}[\- ]?\d{2}")
TELEGRAM_RE = re.compile(r"(?:https?://)?t(?:elegram)?\.me/([A-Za-z0-9_]{4,32})|@([A-Za-z0-9_]{4,32})")
PRICE_RE = re.compile(r"(\d[\d\s]{1,6})\s*(?:byn|руб|р\.|br|byr)", re.I)
ROOMS_RE = re.compile(r"(\d)\s*[- ]?\s*комн", re.I)
AREA_RE = re.compile(r"(\d{2,3}(?:[.,]\d)?)\s*(?:м2|м²|кв\.?\s?м)", re.I)


OWNER_SAFE_MARKERS = ("без агент", "без комисси", "собственник", "хозяин")


def looks_like_noise(text: str) -> bool:
    low = text.lower()
    if any(marker in low for marker in OWNER_SAFE_MARKERS):
        return False
    if any(marker in low for marker in REALTOR_MARKERS):
        return True
    return any(marker in low for marker in DEMAND_MARKERS)


def log(message: str) -> None:
    stamp = datetime.now(timezone.utc).strftime("%H:%M:%S")
    print(f"[{stamp}] {message}", flush=True)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    text = value.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def is_fresh(value: str | None, hours: int = FRESH_HOURS) -> bool:
    parsed = parse_dt(value)
    if parsed is None:
        return False
    return now_utc() - parsed <= timedelta(hours=hours)


def fetch_usd_rate(session: requests.Session) -> float:
    """Официальный курс НБРБ на сегодня; при сбое - запасное значение."""
    try:
        response = session.get(NBRB_USD_URL, params={"parammode": "2"}, timeout=15)
        rate = float(response.json().get("Cur_OfficialRate") or 0)
        if 2.0 < rate < 6.0:
            return round(rate, 2)
    except Exception as error:  # noqa: BLE001
        log(f"usd rate: {type(error).__name__}")
    return USD_BYN_FALLBACK


def text_fingerprint(text: str | None) -> str | None:
    """Отпечаток текста объявления: ловит один и тот же пост, пересланный в разные каналы."""
    normalized = re.sub(r"https?://\S+", " ", (text or "").lower())
    normalized = re.sub(r"[^0-9a-zа-яё]+", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    if len(normalized) < 40:
        return None
    return hashlib.sha1(normalized[:400].encode("utf-8")).hexdigest()


def norm_phone(value: str | None) -> str | None:
    if not value:
        return None
    digits = re.sub(r"\D", "", value)
    if len(digits) == 12 and digits.startswith("375"):
        return "+" + digits
    if len(digits) == 11 and digits.startswith("80"):
        return "+375" + digits[2:]
    if len(digits) == 10 and digits.startswith("0"):
        return "+375" + digits[1:]
    if len(digits) == 9 and digits[0] in "123456789":
        return "+375" + digits
    return None


def find_phone(text: str) -> str | None:
    match = PHONE_RE.search(text or "")
    return norm_phone(match.group(0)) if match else None


def find_telegram(text: str) -> str | None:
    for match in TELEGRAM_RE.finditer(text or ""):
        handle = match.group(1) or match.group(2)
        if handle and handle.lower() not in {"joinchat", "share", "iv"}:
            return handle
    return None


def clean_text(value: str) -> str:
    text = re.sub(r"<br\s*/?>", "\n", value or "", flags=re.I)
    text = re.sub(r"</p>", "\n\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


SOURCE_MENTION_RE = re.compile(
    r"(просмотрите этот каталог|на сайте или в мобильном приложении|love\s*sales|salepost|"
    r"источник|подробнее на|перейти на сайт|https?://|t\.me/|vk\.com/)",
    re.I,
)


def strip_source_mentions(text: str) -> str:
    """Убирает из описания упоминания площадки, откуда взята акция."""
    sentences = re.split(r"(?<=[.!?])\s+", text or "")
    return " ".join(part.strip() for part in sentences if part.strip() and not SOURCE_MENTION_RE.search(part)).strip()


def clamp(value: str, low: int, high: int) -> str:
    text = (value or "").strip()
    if len(text) > high:
        text = text[: high - 1].rstrip() + "…"
    return text


def shorten(value: str, limit: int = 90) -> str:
    text = (value or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(" ,.--:;") + "…"


def to_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).replace(",", ".").replace(" ", "").strip()
    match = re.search(r"\d+(?:\.\d+)?", text)
    return float(match.group(0)) if match else None


def to_int(value: Any) -> int | None:
    number = to_float(value)
    return int(round(number)) if number is not None else None


def city_alias_pattern(alias: str) -> re.Pattern[str]:
    return re.compile(rf"(?<![a-zа-яё]){re.escape(alias)}(?![a-zа-яё])")


_CITY_ALIAS_CACHE: tuple[int, list[str]] = (0, [])


def city_alias_order() -> list[str]:
    """Алиасы пересортировываются, когда список городов пополнился."""
    global _CITY_ALIAS_CACHE
    if _CITY_ALIAS_CACHE[0] != len(CITY_ALIASES):
        _CITY_ALIAS_CACHE = (len(CITY_ALIASES), sorted(CITY_ALIASES, key=len, reverse=True))
    return _CITY_ALIAS_CACHE[1]


def resolve_city(value: str | None) -> str | None:
    if not value:
        return None
    low = value.strip().lower()
    if low in CITY_ALIASES:
        return CITY_ALIASES[low]
    for alias in city_alias_order():
        if city_alias_pattern(alias).search(low):
            return CITY_ALIASES[alias]
    return None


def city_from_text(text: str) -> str | None:
    low = (text or "").lower()
    for alias in city_alias_order():
        if city_alias_pattern(alias).search(low):
            return CITY_ALIASES[alias]
    return None


@dataclass
class RawItem:
    source: str
    source_id: str
    source_url: str
    city_hint: str | None
    text: str
    photos: list[str] = field(default_factory=list)
    phone: str | None = None
    posted_at: str | None = None
    contact_name: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    def as_prompt(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "source_url": self.source_url,
            "city_hint": self.city_hint,
            "posted_at": self.posted_at,
            "phone_hint": self.phone,
            "contact_name": self.contact_name,
            "photos_count": len(self.photos),
            "text": clamp(self.text, 0, 3500),
            "structured": self.extra,
        }


class Supabase:
    def __init__(self, url: str, key: str) -> None:
        if not url or not key:
            raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
        self.url = url
        self.session = requests.Session()
        self.session.headers.update(
            {
                "apikey": key,
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            }
        )

    def get(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        response = self.session.get(f"{self.url}/rest/v1/{table}", params=params, timeout=30)
        if response.status_code >= 400:
            raise RuntimeError(f"GET {table} {response.status_code}: {response.text[:200]}")
        return response.json()

    def insert(self, table: str, payload: dict[str, Any]) -> dict[str, Any] | None:
        response = self.session.post(
            f"{self.url}/rest/v1/{table}",
            data=json.dumps(payload),
            headers={"Prefer": "return=representation"},
            timeout=30,
        )
        if response.status_code >= 400:
            log(f"  ! insert {table} failed {response.status_code}: {response.text[:180]}")
            return None
        rows = response.json()
        return rows[0] if rows else None

    def patch(self, table: str, params: dict[str, str], payload: dict[str, Any]) -> None:
        response = self.session.patch(
            f"{self.url}/rest/v1/{table}",
            params=params,
            data=json.dumps(payload),
            headers={"Prefer": "return=minimal"},
            timeout=30,
        )
        if response.status_code >= 400:
            log(f"  ! patch {table} failed {response.status_code}: {response.text[:180]}")

    def delete(self, table: str, params: dict[str, str]) -> int:
        response = self.session.delete(
            f"{self.url}/rest/v1/{table}",
            params=params,
            headers={"Prefer": "return=representation"},
            timeout=30,
        )
        if response.status_code >= 400:
            log(f"  ! delete {table} failed {response.status_code}: {response.text[:180]}")
            return 0
        # Supabase на DELETE может ответить 204 без тела: пустой ответ - это ноль строк
        if not response.content:
            return 0
        try:
            return len(response.json() or [])
        except ValueError:
            return 0


LISTING_KIND = {"apartments": "apartment", "services": "service", "local_deals": "deal"}


def listing_url(table: str, row_id: str) -> str:
    return f"{SITE_URL}/listing/{LISTING_KIND.get(table, 'apartment')}/{row_id}/"


def enqueue_indexing(sb: Supabase, urls: list[str]) -> int:
    """Кладёт новые адреса в очередь: в IndexNow их отправит шаг после деплоя."""
    unique = list(dict.fromkeys(url for url in urls if url))
    if not unique:
        return 0
    try:
        response = sb.session.post(
            f"{sb.url}/rest/v1/indexing_queue",
            data=json.dumps([{"url": url} for url in unique]),
            headers={"Prefer": "resolution=ignore-duplicates,return=minimal"},
            timeout=30,
        )
    except requests.RequestException as error:
        log(f"indexnow: очередь недоступна ({error})")
        return 0
    if response.status_code >= 400:
        log(f"indexnow: очередь не приняла адреса {response.status_code}: {response.text[:160]}")
        return 0
    return len(unique)


def drop_from_indexing(sb: Supabase, urls: list[str]) -> int:
    """Убирает адреса из очереди IndexNow: снятые объявления не должны попадать в поиск."""
    removed = 0
    for url in dict.fromkeys(url for url in urls if url):
        removed += sb.delete("indexing_queue", {"url": f"eq.{url}"})
    return removed


@dataclass
class Settings:
    openrouter_api_key: str = ""
    openrouter_model: str = DEFAULT_MODEL
    vk_service_token: str = ""
    vk_group_token: str = ""
    vk_group_id: str = ""
    vk_group_posting: bool = False
    vk_user_token: str = ""
    telegram_channels: list[str] = field(default_factory=list)
    usd_rate: float = 0.0
    parser_last_run_at: str = ""


def load_settings(sb: Supabase) -> Settings:
    settings = Settings(
        openrouter_api_key=os.environ.get("OPENROUTER_API_KEY", ""),
        openrouter_model=os.environ.get("OPENROUTER_MODEL", DEFAULT_MODEL),
        vk_service_token=os.environ.get("VK_SERVICE_TOKEN", ""),
        vk_group_token=os.environ.get("VK_GROUP_TOKEN", ""),
        vk_group_id=os.environ.get("VK_GROUP_ID", ""),
        vk_user_token=os.environ.get("VK_USER_TOKEN", ""),
    )
    try:
        rows = sb.get("app_settings", {"select": "*", "id": "eq.1", "limit": "1"})
    except Exception as error:  # noqa: BLE001
        log(f"settings: cannot read app_settings ({error}); using environment")
        rows = []
    if rows:
        row = rows[0]
        settings.openrouter_api_key = (row.get("openrouter_api_key") or "").strip() or settings.openrouter_api_key
        settings.openrouter_model = (row.get("openrouter_model") or "").strip() or settings.openrouter_model
        settings.vk_service_token = (row.get("vk_service_token") or "").strip() or settings.vk_service_token
        settings.vk_group_token = (row.get("vk_group_token") or "").strip() or settings.vk_group_token
        settings.vk_group_id = str(row.get("vk_group_id") or "").strip() or settings.vk_group_id
        settings.vk_group_posting = bool(row.get("vk_group_posting"))
        settings.vk_user_token = (row.get("vk_user_token") or "").strip() or settings.vk_user_token
        settings.parser_last_run_at = str(row.get("parser_last_run_at") or "")
        channels = (row.get("telegram_channels") or "").strip()
        if channels:
            settings.telegram_channels = [c.strip().lstrip("@") for c in channels.split(",") if c.strip()]
    if settings.openrouter_model not in MODELS:
        log(f"settings: unknown model '{settings.openrouter_model}', falling back to {DEFAULT_MODEL}")
        settings.openrouter_model = DEFAULT_MODEL
    log(
        "settings: model=%s openrouter_key=%s vk_token=%s vk_group=%s vk_photos=%s channels=%d"
        % (
            settings.openrouter_model,
            "yes" if settings.openrouter_api_key else "no",
            "yes" if settings.vk_service_token else "no",
            "on" if settings.vk_group_posting and settings.vk_group_token and settings.vk_group_id else "off",
            "yes" if settings.vk_user_token else "no",
            len(settings.telegram_channels),
        )
    )
    return settings


def http_get(
    session: requests.Session, url: str, quiet: bool = False, **kwargs: Any
) -> requests.Response | None:
    try:
        response = session.get(url, timeout=kwargs.pop("timeout", 25), **kwargs)
    except requests.RequestException as error:
        if not quiet:
            log(f"  ! request failed {url}: {error}")
        return None
    if response.status_code >= 400:
        if not quiet:
            log(f"  ! {response.status_code} {url}")
        return None
    return response


# --------------------------------------------------------------------------- Onliner


def onliner_item(
    session: requests.Session, flat: dict[str, Any], city_name: str, enrich: bool = True
) -> RawItem | None:
    stamp = flat.get("last_time_up") or flat.get("created_at")
    if not is_fresh(stamp):
        return None
    detail = enrich_onliner(session, flat) if enrich else {}
    rooms_raw = str(flat.get("rent_type") or "")
    rooms = None
    if match := re.match(r"(\d)\+?_rooms?", rooms_raw):
        rooms = int(match.group(1))
    elif rooms_raw.startswith("room"):
        rooms = 1
    price = to_float((flat.get("price") or {}).get("converted", {}).get("BYN", {}).get("amount"))
    address = (flat.get("location") or {}).get("user_address") or (flat.get("location") or {}).get("address")
    if address:
        address = re.sub(r"^\s*[^,]+,\s*", "", address, count=1)
    text_parts = [
        f"Аренда квартиры, {city_name}",
        f"Адрес: {address}" if address else "",
        f"Комнат: {rooms}" if rooms else "",
        f"Цена: {price:.0f} BYN/мес" if price else "",
        detail.get("description") or "",
        detail.get("amenities") or "",
    ]
    return RawItem(
        source="onliner",
        source_id=str(flat.get("id")),
        source_url=flat.get("url") or f"https://r.onliner.by/ak/apartments/{flat.get('id')}",
        city_hint=city_name,
        text="\n".join(part for part in text_parts if part),
        photos=detail.get("photos") or [],
        phone=detail.get("phone"),
        posted_at=stamp,
        contact_name=detail.get("contact_name"),
        extra={
            "type": "apartment",
            "rooms": rooms,
            "price": price,
            "price_unit": "month",
            "address": address,
            "amenities": detail.get("amenities") or "",
            "owner": bool((flat.get("contact") or {}).get("owner")),
        },
    )


def collect_onliner(session: requests.Session, city: City, per_city: int) -> list[RawItem]:
    params = {
        "bounds[lb][lat]": f"{city.lat - city.dlat:.4f}",
        "bounds[lb][long]": f"{city.lon - city.dlon:.4f}",
        "bounds[rt][lat]": f"{city.lat + city.dlat:.4f}",
        "bounds[rt][long]": f"{city.lon + city.dlon:.4f}",
        "only_owner": "true",
        "page": "1",
    }
    response = http_get(session, "https://ak.api.onliner.by/search/apartments", params=params)
    if response is None:
        return []
    try:
        apartments = response.json().get("apartments") or []
    except ValueError:
        log("  ! onliner: unexpected payload")
        return []

    items: list[RawItem] = []
    for flat in apartments:
        if len(items) >= per_city:
            break
        item = onliner_item(session, flat, city.name)
        if item is None:
            continue
        items.append(item)
        time.sleep(0.4)
    log(f"  onliner {city.name}: {len(items)} fresh")
    return items


def collect_onliner_country(session: requests.Session, pages: int = 3, limit: int = 20) -> list[RawItem]:
    """Вся Беларусь одним запросом: ловит города и деревни вне списка крупных."""
    items: list[RawItem] = []
    for page in range(1, pages + 1):
        params = {
            "bounds[lb][lat]": "51.2",
            "bounds[lb][long]": "23.1",
            "bounds[rt][lat]": "56.2",
            "bounds[rt][long]": "32.8",
            "only_owner": "true",
            "page": str(page),
        }
        response = http_get(session, "https://ak.api.onliner.by/search/apartments", params=params)
        if response is None:
            break
        try:
            apartments = response.json().get("apartments") or []
        except ValueError:
            break
        if not apartments:
            break
        for flat in apartments:
            if len(items) >= limit:
                break
            location = flat.get("location") or {}
            address = location.get("user_address") or location.get("address") or ""
            city = resolve_city(address)
            if not city:
                continue
            item = onliner_item(session, flat, city)
            if item is None:
                continue
            items.append(item)
            time.sleep(0.3)
        time.sleep(0.5)
    log(f"  onliner страна: {len(items)} fresh")
    return items


def enrich_onliner(session: requests.Session, flat: dict[str, Any]) -> dict[str, Any]:
    url = flat.get("url") or f"https://r.onliner.by/ak/apartments/{flat.get('id')}"
    response = http_get(session, url)
    if response is None:
        photo = flat.get("photo")
        return {"photos": [photo] if photo else [], "phone": None}
    page = response.text
    phone = None
    if match := re.search(r'href="tel:([^"]+)"', page):
        phone = norm_phone(match.group(1))
    photos: list[str] = []
    for match in re.finditer(r"background-image:\s*url\((https://imgproxy\.onliner\.by/[^)\"']+)\)", page):
        candidate = match.group(1)
        if candidate not in photos and not is_junk_photo(candidate):
            photos.append(candidate)
    if not photos and flat.get("photo"):
        photos = [flat["photo"]]
    amenities = ""
    block = page.find('class="apartment-info"')
    if block > 0:
        chunk = page[block : block + 6000].split("Советы по безопасности")[0]
        values: list[str] = []
        for raw in re.findall(
            r'<div class="apartment-(?:options|conditions)__item"[^>]*>(.*?)</div>', chunk, re.S
        ):
            value = clean_text(raw)
            if 2 < len(value) < 40 and value not in values and not value.startswith("+"):
                values.append(value)
        amenities = ", ".join(values)[:300]
    description = ""
    if match := re.search(r'<meta name="description" content="([^"]+)"', page):
        description = html.unescape(match.group(1))
    return {
        "photos": photos[:MAX_PHOTOS],
        "phone": phone,
        "amenities": amenities,
        "description": description,
    }


# ----------------------------------------------------------------------------- Realt


def collect_realt(
    session: requests.Session, pages: int = 3, towns: Iterable[tuple[str, str]] = ()
) -> list[RawItem]:
    items: list[RawItem] = []
    targets: list[tuple[str, str]] = [("minsk", "https://realt.by/rent-flat-for-long/")]
    targets += list(towns)
    for slug, base in targets:
        # По городам ходим по одной странице: их много, а очередь свежих объявлений
        # в небольшом городе укладывается в первую.
        town_pages = pages if slug == "minsk" else 1
        town_items = 0
        for page in range(1, town_pages + 1):
            url = f"{base}?searchType=owner&page={page}"
            response = http_get(session, url, quiet=slug != "minsk")
            if response is None:
                break
            payload = extract_next_data(response.text)
            if not payload:
                log("  ! realt: no NEXT_DATA")
                break
            objects = (payload.get("props", {}).get("pageProps", {}) or {}).get("objects") or []
            if not objects:
                break
            for obj in objects:
                city = resolve_city(obj.get("townName"))
                if city is None:
                    continue
                stamp = obj.get("updatedAt") or obj.get("createdAt")
                if not is_fresh(stamp):
                    continue
                if obj.get("agencyName") or obj.get("companyName"):
                    continue
                phones = [norm_phone(p) for p in (obj.get("contactPhones") or [])]
                phone = next((p for p in phones if p), None)
                price = None
                rates = obj.get("priceRates") or {}
                if isinstance(rates, dict) and rates.get("933"):
                    price = to_float(rates["933"])
                if price is None:
                    price = to_float(obj.get("price"))
                description = clean_text(obj.get("description") or obj.get("headline") or "")
                address = " ".join(
                    str(part)
                    for part in [obj.get("streetName"), obj.get("houseNumber")]
                    if part
                )
                text = "\n".join(
                    part
                    for part in [
                        f"Аренда квартиры, {city}",
                        f"Заголовок: {obj.get('title')}" if obj.get("title") else "",
                        f"Адрес: {address}" if address else "",
                        f"Комнат: {obj.get('rooms')}" if obj.get("rooms") is not None else "",
                        f"Площадь: {obj.get('areaTotal')} м²" if obj.get("areaTotal") else "",
                        f"Этаж: {obj.get('storey')}/{obj.get('storeys')}" if obj.get("storey") else "",
                        f"Цена: {price:.0f} BYN/мес" if price else "",
                        description,
                    ]
                    if part
                )
                code = obj.get("code") or obj.get("uuid")
                items.append(
                    RawItem(
                        source="realt",
                        source_id=f"realt-{code}",
                        source_url=f"https://realt.by/rent-flat-for-long/object/{obj.get('code')}/"
                        if obj.get("code")
                        else url,
                        city_hint=city,
                        text=text,
                        photos=[img for img in (obj.get("images") or [])][:MAX_PHOTOS],
                        phone=phone,
                        posted_at=stamp,
                        contact_name=obj.get("contactName"),
                        extra={
                            "type": "apartment",
                            "rooms": obj.get("rooms"),
                            "area": to_float(obj.get("areaTotal")),
                            "floor": obj.get("storey"),
                            "total_floors": obj.get("storeys"),
                            "price": price,
                            "price_unit": "month",
                            "address": address,
                        },
                    )
                )
                town_items += 1
            time.sleep(0.5)
        if slug != "minsk":
            log(f"  realt {slug}: {town_items}")
        time.sleep(0.4)
    log(f"  realt: {len(items)} fresh из {len(targets)} городов")
    return items


def extract_next_data(page: str) -> dict[str, Any] | None:
    match = re.search(
        r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', page, re.S
    )
    if not match:
        return None
    try:
        return json.loads(match.group(1))
    except ValueError:
        return None


# ---------------------------------------------------------------------------- GoHome

GOHOME_SLUGS = {
    "minsk": "Минск",
    "brest": "Брест",
    "vitebsk": "Витебск",
    "gomel": "Гомель",
    "mogilev": "Могилёв",
    "grodno": "Гродно",
    "bobruysk": "Бобруйск",
    "baranovichi": "Барановичи",
    "pinsk": "Пинск",
    "lida": "Лида",
    "soligorsk": "Солигорск",
    "novopolotsk": "Новополоцк",
    "orsha": "Орша",
    "mozyr": "Мозырь",
    "borisov": "Борисов",
    "molodechno": "Молодечно",
}

GOHOME_AGENCY_RE = re.compile(
    r"ООО|ОАО|ЗАО|УП\s|унитарн|агентств|риэлтор|риелтор|комисси|посредник|подбор квартир", re.I
)


def _gohome_cards(html_text: str) -> list[str]:
    return [block for block in html_text.split('class="w-object-list-item')[1:] if "/ads/view/" in block]


def parse_gohome_card(block: str, price_unit: str) -> RawItem | None:
    flat = re.sub(r"\s+", " ", block)
    match = re.search(r"/ads/view/(\d+)", flat)
    if not match:
        return None
    source_id = match.group(1)

    label = None
    if found := re.search(r'aria-label="Открыть объявление: ([^"]+)"', flat):
        label = clean_text(found.group(1))
    elif found := re.search(r'alt="Снять ([^"]+?)\. Фото 1"', flat):
        label = clean_text(found.group(1))
    if not label:
        return None

    phone = None
    if found := re.search(r"tel:(\+?\d{9,15})", flat):
        phone = norm_phone(found.group(1))
    if not phone:
        return None

    description = ""
    if found := re.search(r'class="description">(.*?)</div>', flat, re.S):
        description = clean_text(found.group(1))
    if GOHOME_AGENCY_RE.search(f"{label} {description}"):
        return None

    price = None
    if found := re.search(r'class="price primary">\s*([\d\s\u00a0]+)\s*руб', flat):
        price = to_float(re.sub(r"[^\d]", "", found.group(1)))
    if price is None:
        return None

    stamp = None
    if found := re.search(r"Дата обновления:</span>\s*([\d.]{8,10})", flat):
        try:
            stamp = datetime.strptime(found.group(1), "%d.%m.%Y").isoformat()
        except ValueError:
            stamp = None
    if stamp and not is_fresh(stamp, hours=24 * 7):
        return None

    parts = [clean_text(part) for part in label.split(",")]
    city = next((resolve_city(part) for part in parts if resolve_city(part)), None)
    if city is None:
        return None
    city_index = next(index for index, part in enumerate(parts) if resolve_city(part))
    address = ", ".join(part for part in parts[city_index + 1 :] if part)

    rooms = None
    if found := re.search(r"(\d)-комнатн", label):
        rooms = int(found.group(1))
    elif "студи" in label.lower():
        rooms = 1

    area = None
    if found := re.search(r"(\d+[.,]?\d*)\s*м\b", description or label):
        area = to_float(found.group(1).replace(",", "."))

    photos: list[str] = []
    for found in re.finditer(r'(?:data-src|src)="(/thumbs/[^"]+)"', flat):
        url = "https://gohome.by" + found.group(1)
        if url not in photos:
            photos.append(url)

    period = "сутки" if price_unit == "day" else "мес"
    text_parts = [
        label,
        f"Адрес: {address}" if address else "",
        f"Цена: {price:.0f} BYN/{period}",
        description,
    ]
    return RawItem(
        source="gohome",
        source_id=source_id,
        source_url=f"https://gohome.by/ads/view/{source_id}",
        city_hint=city,
        text="\n".join(part for part in text_parts if part),
        photos=photos[:MAX_PHOTOS],
        phone=phone,
        posted_at=stamp,
        extra={
            "type": "apartment",
            "rooms": rooms,
            "area": area,
            "price": price,
            "price_unit": price_unit,
            "address": address,
        },
    )


def enrich_gohome(session: requests.Session, item: RawItem) -> None:
    response = http_get(session, item.source_url)
    if response is None:
        return
    photos = list(item.photos)
    for found in re.finditer(r'(?:src|data-src)="(/thumbs/[^"]+)"', response.text):
        url = "https://gohome.by" + found.group(1)
        if url not in photos:
            photos.append(url)
    item.photos = photos[:MAX_PHOTOS]


def collect_gohome(
    session: requests.Session,
    slugs: Iterable[str] | None = None,
    per_city: int = 20,
    per_day: int = 20,
) -> list[RawItem]:
    items: list[RawItem] = []
    for slug in slugs or list(GOHOME_SLUGS):
        response = http_get(session, f"https://gohome.by/rent/flat/{slug}")
        if response is None:
            continue
        added = 0
        for block in _gohome_cards(response.text):
            if added >= per_city:
                break
            item = parse_gohome_card(block, "month")
            if item:
                if len(item.photos) < 4:
                    enrich_gohome(session, item)
                items.append(item)
                added += 1
        log(f"  gohome {slug}: {added}")
        time.sleep(0.3)

    response = http_get(session, "https://gohome.by/rent/flat/one-day")
    if response is not None:
        added = 0
        for block in _gohome_cards(response.text):
            if added >= per_day:
                break
            item = parse_gohome_card(block, "day")
            if item:
                if len(item.photos) < 4:
                    enrich_gohome(session, item)
                items.append(item)
                added += 1
        log(f"  gohome посуточно: {added}")
    return items



# -------------------------------------------------------------------------- Telegram


def collect_telegram(session: requests.Session, channels: Iterable[str], per_channel: int = 20) -> list[RawItem]:
    items: list[RawItem] = []
    for channel in channels:
        response = http_get(session, f"https://t.me/s/{channel}")
        if response is None:
            continue
        found = 0
        for block in re.split(r'<div class="tgme_widget_message_wrap', response.text)[1:]:
            post = re.search(r'data-post="([^"]+)"', block)
            if not post:
                continue
            stamp_match = re.search(r'<time datetime="([^"]+)"', block)
            if not is_fresh(stamp_match.group(1) if stamp_match else None):
                continue
            text_match = re.search(
                r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', block, re.S
            )
            text = clean_text(text_match.group(1)) if text_match else ""
            if len(text) < 30:
                continue
            photos = []
            for match in re.finditer(r"background-image:\s*url\('([^']+)'\)", block):
                if match.group(1) not in photos:
                    photos.append(match.group(1))
            handle, message_id = post.group(1).split("/", 1)
            city = city_from_text(text) or city_from_channel(handle)
            items.append(
                RawItem(
                    source="telegram",
                    source_id=f"tg-{handle}-{message_id}",
                    source_url=f"https://t.me/{handle}/{message_id}",
                    city_hint=city,
                    text=text,
                    photos=photos[:MAX_PHOTOS],
                    phone=find_phone(text),
                    posted_at=stamp_match.group(1) if stamp_match else None,
                )
            )
            found += 1
            if found >= per_channel:
                break
        log(f"  telegram @{channel}: {found}")
        time.sleep(0.3)
    return items


def city_from_channel(handle: str) -> str | None:
    low = handle.lower().replace("_", " ").replace("-", " ")
    for alias, city in CITY_ALIASES.items():
        if alias in low:
            return city
    return None


# ------------------------------------------------------------------------------- VK


def vk_call(session: requests.Session, method: str, token: str, **params: Any) -> dict[str, Any] | None:
    payload = {"access_token": token, "v": "5.199", **params}
    response = http_get(session, f"https://api.vk.com/method/{method}", params=payload)
    if response is None:
        return None
    try:
        data = response.json()
    except ValueError:
        return None
    if "error" in data:
        log(f"  ! vk {method}: {data['error'].get('error_msg')}")
        return None
    return data.get("response")


VK_QUERIES = [
    "аренда квартиры",
    "сдам квартиру",
    "квартира на сутки",
    "ремонт квартир сантехник электрик",
    "грузоперевозки",
    "отдам даром",
]


def collect_vk(session: requests.Session, token: str, per_query: int = 20) -> list[RawItem]:
    """Ищет свежие посты ВК через newsfeed.search (работает на сервисном токене)."""
    if not token:
        log("  vk: skipped (no vk_service_token)")
        return []
    items: list[RawItem] = []
    seen: set[str] = set()
    for city_name in CITIES:
        for query in VK_QUERIES:
            found = vk_call(
                session,
                "newsfeed.search",
                token,
                q=f"{query} {city_name}",
                count=per_query,
                extended=0,
            )
            posts = (found or {}).get("items") or []
            for post in posts:
                owner_id = post.get("owner_id") or post.get("from_id")
                post_id = post.get("id")
                if not owner_id or not post_id:
                    continue
                key = f"{owner_id}_{post_id}"
                if key in seen:
                    continue
                seen.add(key)
                stamp = datetime.fromtimestamp(post.get("date", 0), tz=timezone.utc).isoformat()
                if not is_fresh(stamp):
                    continue
                text = clean_text(post.get("text") or "")
                if len(text) < 40:
                    continue
                photos = []
                for attachment in post.get("attachments") or []:
                    if attachment.get("type") != "photo":
                        continue
                    sizes = (attachment.get("photo") or {}).get("sizes") or []
                    if sizes:
                        best = max(sizes, key=lambda size: size.get("width", 0) * size.get("height", 0))
                        photos.append(best.get("url"))
                items.append(
                    RawItem(
                        source="vk",
                        source_id=f"vk-{key}",
                        source_url=f"https://vk.com/wall{owner_id}_{post_id}",
                        city_hint=city_name,
                        text=text,
                        photos=[p for p in photos if p][:MAX_PHOTOS],
                        phone=find_phone(text),
                        posted_at=stamp,
                    )
                )
            time.sleep(0.34)
    log(f"  vk: {len(items)} fresh posts from {len(CITIES) * len(VK_QUERIES)} queries")
    return items


# ---------------------------------------------------------------------------- Anika

ANIKA_BASE = "https://anika.by"
ANIKA_QUERIES = (
    "аренда квартиры",
    "квартира на сутки",
    "аренда дома",
    "сантехник",
    "электрик",
    "ремонт квартир",
    "грузоперевозки",
    "репетитор",
    "уборка квартир",
    "мастер на час",
    "уборка",
    "клининг",
    "натяжные потолки",
)
ANIKA_SALE_MARKERS = ("продам", "продажа", "продается", "продаётся", "продаю", "куплю", "обменяю")
ANIKA_AGE_RE = re.compile(r"(\d+)\s*(минут|час|дн|день|дня|дней|недел|месяц)", re.I)


def anika_stamp(label: str) -> str | None:
    low = (label or "").strip().lower()
    if not low:
        return None
    if "вчера" in low:
        return (now_utc() - timedelta(days=1)).isoformat()
    if "сегодня" in low or "только что" in low:
        return now_utc().isoformat()
    found = ANIKA_AGE_RE.search(low)
    if not found:
        return None
    amount = int(found.group(1))
    unit = found.group(2)
    if unit.startswith("минут"):
        delta = timedelta(minutes=amount)
    elif unit.startswith("час"):
        delta = timedelta(hours=amount)
    elif unit.startswith("недел"):
        delta = timedelta(weeks=amount)
    elif unit.startswith("месяц"):
        delta = timedelta(days=30 * amount)
    else:
        delta = timedelta(days=amount)
    return (now_utc() - delta).isoformat()


def anika_cards(html_text: str) -> list[str]:
    return re.split(r'<div class="simple-prod', html_text)[1:]


def parse_anika_card(block: str) -> RawItem | None:
    link = re.search(r'<a class="img" href="(https://anika\.by/[^"]+)"', block)
    if link is None:
        return None
    url = link.group(1)
    id_found = re.search(r"_(\d+)$", url)
    if id_found is None:
        return None

    title_found = re.search(r'<a class="title"[^>]*title="([^"]*)"', block)
    title = clean_text(title_found.group(1)) if title_found else ""

    city_found = re.search(r'class="homeloc">\s*<span>([^<]+)</span>', block)
    city = resolve_city(city_found.group(1)) if city_found else None

    price_found = re.search(r'<div class="price isList"><span>([^<]+)</span>', block)
    price_text = clean_text(price_found.group(1)) if price_found else ""

    date_found = re.search(r'<div class="publish isGrid">([^<]+)</div>', block)
    stamp = anika_stamp(date_found.group(1)) if date_found else None
    if not is_fresh(stamp, hours=FRESH_HOURS * 2):
        return None

    snippet_found = re.search(r'<div class="description isList">(.*?)</div>', block, re.S)
    snippet = clean_text(snippet_found.group(1)) if snippet_found else ""

    low = f"{title} {snippet}".lower()
    if any(marker in low for marker in ANIKA_SALE_MARKERS):
        return None

    parts = [title, f"Город: {city}" if city else "", f"Цена: {price_text}" if price_text else "", snippet]
    return RawItem(
        source="anika",
        source_id=f"anika-{id_found.group(1)}",
        source_url=url,
        city_hint=city,
        text="\n".join(part for part in parts if part),
        posted_at=stamp,
    )


def enrich_anika(session: requests.Session, item: RawItem) -> None:
    response = http_get(session, item.source_url)
    if response is None:
        return
    page = response.text

    for raw in re.findall(r'href="tel:([^"]+)"', page):
        phone = norm_phone(raw)
        if phone:
            item.phone = phone
            break

    name_found = re.search(r'class="namecalling">\s*([^<\n]{2,40})', page)
    if name_found:
        item.contact_name = clean_text(name_found.group(1))[:40] or None

    place_found = re.search(r'<meta property="og:place" content="([^"]*)"', page)
    place = html.unescape(place_found.group(1)) if place_found else ""

    start = page.find('<div class="text-collaboration">')
    description = ""
    if start >= 0:
        description = clamp(clean_text(page[start : start + 9000]), 0, 2000)
    if description:
        item.text = f"{item.text}\n{description}"

    cover_found = re.search(r'<meta property="og:image" content="([^"]*)"', page)
    folder = None
    if cover_found:
        folder_found = re.search(r"/oc-content/uploads/(\d+)/", cover_found.group(1))
        folder = folder_found.group(1) if folder_found else None

    photos: list[str] = []
    for found in re.finditer(r"https://anika\.by/oc-content/uploads/(\d+)/([\w\-]+\.(?:jpg|jpeg|png|webp))", page):
        if folder and found.group(1) != folder:
            continue
        url = f"https://anika.by/oc-content/uploads/{found.group(1)}/{found.group(2)}"
        if url not in photos:
            photos.append(url)
    if photos:
        item.photos = photos[:MAX_PHOTOS]

    extra = {"address": place} if place else {}
    if extra:
        item.extra.update(extra)


# ------------------------------------------------------------------------------ PRACA


PRACA_BASE = "https://praca.by"
PRACA_AGENCY = re.compile(r"кадров|подбор персонал|рекрут|агентств|hr[- ]?агент|лизинг персонал", re.I)
PRACA_CITY_LINK = re.compile(r'href="/rabota-([a-z0-9-]+)/"[^>]*>\s*([А-ЯЁ][^<]{2,20})\s*<')
PRACA_TITLE = re.compile(r'vac-small__title-link[^>]*>\s*<h2>(.*?)</h2>', re.S)
PRACA_SALARY = re.compile(r'vac-small__salary[^>]*>(.*?)</div>', re.S)
PRACA_ORG = re.compile(r'vac-small__organization[^>]*>(.*?)</a>', re.S)
PRACA_ID = re.compile(r'href="/vacancy/(\d+)/"')
PRACA_CITIES = {
    "Минск": "minsk",
    "Гомель": "gomel",
    "Гродно": "grodno",
    "Брест": "brest",
    "Витебск": "vitebsk",
    "Могилёв": "mogilev",
    "Бобруйск": "bobruysk",
    "Барановичи": "baranovichi",
}
PRACA_TRADE = re.compile(
    r"слесар|сантехн|электрик|электромонт|монтажник|отдел|плиточ|маляр|штукатур|кровел|сварщ|столяр|"
    r"ремонт|строит|мастер|автомехан|автослесар|автоэлектр|грузоперевоз|водител|механ|кондиционер|"
    r"холодильн|бытовой техник|мебел|прораб|стропальщик|токар|фрезеровщ|сборщик|сварк|"
    r"продав|кассир|грузчик|повар|официант|бармен|уборщ|кладовщик|комплектовщ|фасовщ|"
    r"оператор|менеджер|инженер|технолог|механик|энергетик|лаборант|медсестр|сиделк|"
    r"охранник|разнорабоч|подсобн|курьер|шве|парикмахер|маникюр|администратор|диспетчер|"
    r"экспедитор|тракторист|машинист|крановщ|бетонщ|арматурщ|каменщ|плотник|стекольщик|"
    r"наладчик|слесар|токарь|дворник|садовник|животновод|доярк|пекар|кондитер|мясник|"
    r"заправщик|мойщик|шиномонтаж|кузовщ|рихтовщ|маляр",
    re.I,
)
PRACA_NOISE = ("Для обеспечения удобства", "cookies", "Внимание! При выборе")


PRACA_TRANSLIT = str.maketrans(
    {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z",
        "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
        "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh",
        "щ": "shch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya", "’": "",
    }
)


def praca_slug(name: str) -> str:
    slug = name.lower().translate(PRACA_TRANSLIT).replace(" ", "-")
    return re.sub(r"[^a-z0-9\-]", "", slug)


def praca_city_map(session: requests.Session) -> dict[str, str]:
    """Города praca.by берём с их главной: там ссылки на все города, включая мелкие."""
    response = http_get(session, PRACA_BASE + "/")
    if response is None:
        return dict(PRACA_CITIES)
    slugs = set(re.findall(r"/rabota-([a-z0-9\-]+)/", response.text))
    mapping = {name: slug for name in CITIES if (slug := praca_slug(name)) in slugs}
    for name, slug in PRACA_CITIES.items():
        mapping.setdefault(name, slug)
    return mapping


def praca_blocks(html: str) -> list[str]:
    return [chunk for chunk in re.split(r"<li\b", html) if "vac-small__title-link" in chunk][:60]


def clean_html_text(raw: str) -> str:
    text = re.sub(r"<script.*?</script>|<style.*?</style>", " ", raw, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def collect_praca(session: requests.Session, limit: int = 60, per_city: int = 2, pages: int = 1) -> list[RawItem]:
    """Вакансии praca.by: только рабочие специальности, без кадровых агентств."""
    items: list[RawItem] = []
    seen: set[str] = set()
    cities = praca_city_map(session)
    names = list(cities)
    # каждый прогон начинаем с другого города, чтобы мелкие тоже доходили
    shift = (datetime.now(timezone.utc).timetuple().tm_yday * 24 + datetime.now(timezone.utc).hour) % max(len(names), 1)
    names = names[shift:] + names[:shift]
    log(f"  praca: городов {len(names)}, старт с {names[0] if names else '-'}")
    for city_name in names:
        slug = cities[city_name]
        if len(items) >= limit:
            break
        city_added = 0
        for page in range(1, pages + 1):
            if len(items) >= limit:
                break
            url = f"{PRACA_BASE}/rabota-{slug}/" + (f"?page={page}" if page > 1 else "")
            response = http_get(session, url)
            if response is None:
                break
            for block in praca_blocks(response.text):
                if len(items) >= limit or city_added >= per_city:
                    break
                found = PRACA_ID.search(block)
                title_match = PRACA_TITLE.search(block)
                if not found or not title_match:
                    continue
                vacancy_id = found.group(1)
                if vacancy_id in seen:
                    continue
                title = clean_html_text(title_match.group(1))
                if not PRACA_TRADE.search(title):
                    continue
                org = clean_html_text(PRACA_ORG.search(block).group(1)) if PRACA_ORG.search(block) else ""
                if PRACA_AGENCY.search(org):
                    continue
                seen.add(vacancy_id)
                detail = http_get(session, f"{PRACA_BASE}/vacancy/{vacancy_id}/")
                if detail is None:
                    continue
                text = clean_html_text(detail.text)
                phone_match = re.search(r"\+375[\s\-()0-9]{9,18}", detail.text)
                if phone_match is None:
                    continue
                salary_raw = PRACA_SALARY.search(block)
                salary_text = clean_html_text(salary_raw.group(1)) if salary_raw else ""
                body = text
                marker = title[:40]
                if marker and marker in body:
                    body = body.split(marker, 1)[1]
                for noise in PRACA_NOISE:
                    body = body.split(noise)[0]
                body = body.strip()[:1800]
                items.append(
                    RawItem(
                        source="praca",
                        source_id=vacancy_id,
                        source_url=f"{PRACA_BASE}/vacancy/{vacancy_id}/",
                        city_hint=city_name,
                        text=f"{title}\nОрганизация: {org}\nЗарплата: {salary_text}\n{body}",
                        phone=norm_phone(phone_match.group(0)) if phone_match else None,
                        extra={"is_job": True, "price_unit": "month", "employer": org},
                    )
                )
                city_added += 1
                time.sleep(0.3)
            time.sleep(0.3)
    log(f"  praca: {len(items)} вакансий")
    return items


# ------------------------------------------------------------------------------ DOSKA / IBIZ


DOSKA_BASE = "https://doska.info"
DOSKA_ITEM = re.compile(r'href="https://doska\.info/(\d+)"')
IBIZ_BASE = "https://ibiz.by"
IBIZ_AD = re.compile(r'href="//ibiz\.by/[^"?]*/\?show=ad&ad_id=(\d+)"')
FIRM_MARK = re.compile(r"\bООО\b|\bОАО\b|\bЧУП\b|\bУП\b|унитарн|ИП\s|агентств|риелтор|риэлтор|кадров", re.I)


def page_field(markup: str, prop: str) -> str:
    found = re.search(rf'<meta[^>]+property="og:{prop}"[^>]+content="([^"]*)"', markup)
    if found is None:
        found = re.search(rf'<meta[^>]+content="([^"]*)"[^>]+property="og:{prop}"', markup)
    return html.unescape(found.group(1)).strip() if found else ""


def detect_city(markup: str) -> str | None:
    best, best_hits = None, 0
    for city in CITIES:
        hits = len(re.findall(re.escape(city), markup[:60000], re.I))
        if hits > best_hits:
            best, best_hits = city, hits
    return best


def plain_text(markup: str) -> str:
    text = re.sub(r"<script.*?</script>|<style.*?</style>", " ", markup, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def collect_doska(session: requests.Session, limit: int = 8) -> list[RawItem]:
    items: list[RawItem] = []
    seen: set[str] = set()
    for page in range(1, 3):
        if len(items) >= limit:
            break
        url = f"{DOSKA_BASE}/by/" + (f"?page={page}" if page > 1 else "")
        response = http_get(session, url)
        if response is None:
            break
        for item_id in DOSKA_ITEM.findall(response.text):
            if len(items) >= limit:
                break
            if item_id in seen:
                continue
            seen.add(item_id)
            detail = http_get(session, f"{DOSKA_BASE}/{item_id}")
            if detail is None:
                continue
            title = page_field(detail.text, "title") or ""
            description = page_field(detail.text, "description")
            text = plain_text(detail.text)[:2500]
            if FIRM_MARK.search(title):
                continue
            phone_match = re.search(r"\+375[\s\-()0-9]{9,18}", detail.text)
            if phone_match is None:
                continue
            city = detect_city(detail.text)
            if not city:
                continue
            items.append(
                RawItem(
                    source="doska",
                    source_id=item_id,
                    source_url=f"{DOSKA_BASE}/{item_id}",
                    city_hint=city,
                    text=f"{title}\n{description}\n{text}",
                    phone=norm_phone(phone_match.group(0)),
                )
            )
            time.sleep(0.3)
        time.sleep(0.3)
    log(f"  doska: {len(items)} объявлений")
    return items


def collect_ibiz(session: requests.Session, limit: int = 8) -> list[RawItem]:
    items: list[RawItem] = []
    seen: set[str] = set()
    response = http_get(session, f"{IBIZ_BASE}/userads")
    if response is None:
        return items
    for ad_id in IBIZ_AD.findall(response.text):
        if len(items) >= limit:
            break
        if ad_id in seen:
            continue
        seen.add(ad_id)
        url = f"{IBIZ_BASE}/userads/?show=ad&ad_id={ad_id}"
        detail = http_get(session, url)
        if detail is None:
            continue
        heading = re.search(r"<h1[^>]*>(.*?)</h1>", detail.text, re.S)
        title = html.unescape(re.sub(r"<[^>]+>", "", heading.group(1))).strip() if heading else page_field(detail.text, "title")
        if not title or FIRM_MARK.search(title):
            continue
        text = plain_text(detail.text)
        if FIRM_MARK.search(text[:400]):
            continue
        phone_match = re.search(r"\+375[\s\-()0-9]{9,18}", detail.text)
        if phone_match is None:
            continue
        city = detect_city(detail.text)
        if not city:
            continue
        items.append(
            RawItem(
                source="ibiz",
                source_id=ad_id,
                source_url=url,
                city_hint=city,
                text=f"{title}\n{text[:2000]}",
                phone=norm_phone(phone_match.group(0)),
            )
        )
        time.sleep(0.3)
    log(f"  ibiz: {len(items)} объявлений")
    return items


def collect_anika(
    session: requests.Session,
    queries: Iterable[str] | None = None,
    per_query: int = 8,
    pages: int = 1,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen: set[str] = set()
    for query in queries or ANIKA_QUERIES:
        added = 0
        for page in range(1, pages + 1):
            if added >= per_query:
                break
            url = f"{ANIKA_BASE}/index.php?page=search&sPattern={quote(query)}&iPage={page}"
            response = http_get(session, url)
            if response is None:
                log(f"  anika '{query}' p{page}: unavailable")
                break
            for block in anika_cards(response.text):
                if added >= per_query:
                    break
                item = parse_anika_card(block)
                if item is None or item.source_id in seen:
                    continue
                seen.add(item.source_id)
                enrich_anika(session, item)
                if not item.phone:
                    continue
                items.append(item)
                added += 1
                time.sleep(0.4)
            time.sleep(0.4)
        log(f"  anika '{query}': {added}")
    return items



# ------------------------------------------------------------------------------ VNE


VNE_BASE = "https://vne.by"
VNE_PAGES = 6
VNE_MAX_AGE_DAYS = 14
VNE_MONTHS = {
    "янв": 1, "фев": 2, "мар": 3, "апр": 4, "ма": 5, "июн": 6,
    "июл": 7, "авг": 8, "сен": 9, "окт": 10, "ноя": 11, "дек": 12,
}
VNE_DATE_RE = re.compile(r"(\d{1,2})\s+([а-яё]+)\s+(\d{4})(?:\s+в\s+(\d{1,2}):(\d{2}))?", re.I)


def vne_stamp(label: str) -> str | None:
    found = VNE_DATE_RE.search(label or "")
    if found is None:
        return None
    month = VNE_MONTHS.get(found.group(2)[:3].lower())
    if month is None:
        return None
    try:
        stamp = datetime(
            int(found.group(3)),
            month,
            int(found.group(1)),
            int(found.group(4) or 0),
            int(found.group(5) or 0),
            tzinfo=timezone.utc,
        )
    except ValueError:
        return None
    return stamp.isoformat()


def vne_cards(page: str) -> list[str]:
    return re.split(r'<div class="item-list">', page)[1:]


def parse_vne_card(block: str) -> RawItem | None:
    link = re.search(r"class=\"add-title\"><a href='([^']+)'>([^<]+)</a>", block)
    if link is None:
        return None
    url = link.group(1)
    title = clean_text(link.group(2))
    if not title:
        return None

    date_found = re.search(r'class="date">\s*<i[^>]*></i>&nbsp;([^<]+)</span>', block)
    stamp = vne_stamp(date_found.group(1)) if date_found else None
    if not is_fresh(stamp, hours=24 * VNE_MAX_AGE_DAYS):
        return None

    id_found = re.search(r"/(\d+)-[^/]*\.html$", url)
    if id_found is None:
        return None

    category_found = re.search(r'class="category">[^<]*<i[^>]*></i>([^<]+)<', block)
    category = clean_text(category_found.group(1)) if category_found else ""
    price_found = re.search(r'class="item-price">\s*([^<]+?)\s*</span>', block)
    price = clean_text(price_found.group(1)) if price_found else ""
    image_found = re.search(r'<img class="thumbnail[^"]*" src="([^"]+)"', block)

    photo = ""
    if image_found:
        photo = image_found.group(1)
        if photo.startswith("/"):
            photo = VNE_BASE + photo

    parts = [
        title,
        f"Раздел: {category}" if category else "",
        f"Цена: {price}" if price else "",
    ]
    return RawItem(
        source="vne",
        source_id=f"vne-{id_found.group(1)}",
        source_url=url,
        city_hint=None,
        text="\n".join(part for part in parts if part),
        photos=[photo] if photo else [],
        posted_at=stamp,
    )


def enrich_vne(session: requests.Session, item: RawItem) -> None:
    response = http_get(session, item.source_url)
    if response is None:
        return
    page = response.text

    description_found = re.search(r'<ul class="Ads-options">.*?</ul>\s*<p>(.*?)</p>', page, re.S)
    if description_found:
        description = clamp(clean_text(description_found.group(1)), 0, 2000)
        if description:
            item.text = f"{item.text}\n{description}"

    name_found = re.search(r'class=" icon-user">\s*</i>\s*([^<]{2,40})</span>', page)
    if name_found:
        item.contact_name = clean_text(name_found.group(1))[:40] or None

    field_found = re.search(r'id="(f_\d+_\d+)"', page)
    if field_found is None:
        return
    phone_response = http_get(
        session,
        f"{VNE_BASE}/ajax_data/phone/",
        params={"data": field_found.group(1)},
        headers={"X-Requested-With": "XMLHttpRequest", "Referer": item.source_url},
    )
    if phone_response is None:
        return
    try:
        payload = phone_response.json()
    except ValueError:
        return
    if payload.get("hide"):
        return
    item.phone = norm_phone(str(payload.get("phone") or ""))


def collect_vne(session: requests.Session, limit: int = 12) -> list[RawItem]:
    items: list[RawItem] = []
    seen: set[str] = set()
    for page_number in range(1, VNE_PAGES + 1):
        if len(items) >= limit:
            break
        response = http_get(session, f"{VNE_BASE}/search/page{page_number}.html?")
        if response is None:
            continue
        for block in vne_cards(response.text):
            if len(items) >= limit:
                break
            item = parse_vne_card(block)
            if item is None or item.source_id in seen:
                continue
            seen.add(item.source_id)
            enrich_vne(session, item)
            if not item.phone:
                continue
            items.append(item)
            time.sleep(0.5)
    log(f"  vne: {len(items)} fresh")
    return items


# ----------------------------------------------------------------------------- LLM


SYSTEM_PROMPT = """Ты - редактор-классификатор объявлений для сервиса Avizo BY (Беларусь).
На вход приходит сырой пост или карточка объявления. Верни ТОЛЬКО JSON без пояснений.

Задача: отбросить мусор и вернуть чистые данные для публикации.

ОТКЛОНЯЙ (keep=false, reason):
- риелторов и агентства: слова «агентство», «риэлтор», «комиссия», «УНП», «лицензия», «ООО», «подбор квартир», «база квартир», несколько вариантов в одном посте;
- спам, рекламу каналов, розыгрыши, объявления без контактов и без ссылки на оригинал;
- объявления не про Беларусь: Россия, Польша, Литва, Латвия, Украина и другие страны;
- объявления без города или района - город нужен, чтобы поставить объявление в раздел.

СЧИТАЙ НОРМАЛЬНЫМ (keep=true), даже если в тексте нет телефона:
- вакансию (работа, требуется сотрудник, есть работодатель, город, зарплата) - это не мусор,
  type=service, НЕ отклоняй её за слово «вакансия»;
- одна карточка объявления с ценой, адресом, площадью и ссылкой на площадку (kufar, realt, onliner) -
  контакты оставь null, человек откроет оригинал по ссылке source_url;
- канал-агрегатор, который публикует такие карточки по одной.
Отклоняй только подборки из нескольких вариантов в одном посте и явную рекламу агентств
(«подбор квартир», «база квартир», «комиссия», «УНП», «лицензия»).

ТИП (type):
- apartment - аренда квартиры от собственника: долгосрочная или посуточная;
- repair - мастер ремонта/стройки/сантехник/электрик/плиточник/мебельщик;
- service - прочие услуги: авто, красота, грузоперевозки, уборка, репетиторы, праздники, питомцы;
- deal - акция или скидка заведения города.

ПОЛЯ:
title - 20-90 символов, по-русски, без КАПСА и эмодзи, без слов «срочно», «торг»;
          для посуточной аренды добавь слово «посуточно»;
description - естественный рерайт всего текста своими словами без сокращений: сохрани смысл оригинала целиком, все условия, числа, цену, метраж, адреса, районы и город; 3-6 предложений, от 300 символов, до 1500 символов, если в оригинале много деталей; без ссылок на другие сайты и без телефона внутри текста;
city - город из текста по-русски, как он написан: и большой, и маленький (Минск, Борисов, Заславль, Кобрин);
district - район города или null;
address - улица и дом, если есть, иначе null;
rooms - число комнат (0 для студии), только для квартир;
area - площадь м² числом, только для квартир;
floor, total_floors - этаж и этажность, только для квартир;
price - число в BYN (для квартир за месяц или за сутки, для услуг за час/работу/выезд, для акции null);
        если в тексте цена в долларах ($, USD, у.е.) - пересчитай в BYN по курсу __USD_RATE__ и округли до десятков;
price_unit - month | day | hour | m2 | job | visit (day - только для посуточной аренды квартир);
category - для repair одно из: remont, santehnika, elektrika, stroyka, mebel, plitka, okna, kondicionery;
           для service одно из: auto, beauty, cargo, tutors, cleaning, pets, events, other;
           для deal одно из: food, beauty, fitness, shops, kids, services;
experience_years - опыт мастера числом или null;
place_name - название заведения для акции или null;
discount - текст скидки («-20%», «2 по цене 1») или null;
contact_name - имя человека, если указано;
contact_phone - телефон в формате +375XXXXXXXXX, только из текста;
contact_telegram - ник без @, только из текста;
contact_viber - телефон для Viber или null.

Формат ответа:
{"keep": true, "type": "apartment", "title": "...", "description": "...", "city": "Минск",
 "district": null, "address": null, "rooms": 2, "area": 54.5, "floor": 5, "total_floors": 9,
 "price": 450, "price_unit": "month", "category": null, "experience_years": null,
 "place_name": null, "discount": null, "contact_name": null, "contact_phone": null,
 "contact_telegram": null, "contact_viber": null}

Если keep=false: {"keep": false, "reason": "кратко почему"}."""



# ----------------------------------------------------------------------- Weekend.by

# Города из выбора города на weekend.by: у площадки их около шестидесяти,
# а не семь областных центров. Список снят с самого сайта.
WEEKEND_CITIES: tuple[str, ...] = (
    "baranovichi", "beryoza", "bobrujsk", "borisov", "borovliany", "braslav", "brest",
    "dzerzhinsk", "fanipol", "glubkoe", "gomel", "gorki", "grodno", "ivacevichi",
    "klimovichi", "kobrin", "kolodishchi", "kostyukovichi", "krupki", "lepel", "lida",
    "logojsk", "loshnica", "lyuban", "machulishchi", "marjina-gorka", "minsk", "mogilev",
    "molodechno", "mosty", "mozyr", "myadel", "nesvizh", "novopolock", "orsha",
    "osipovichi", "petrikov", "pinsk", "polock", "rechica", "rogachyov", "shklov",
    "slonim", "sluck", "smolevichi", "smorgon", "soligorsk", "stolin", "svetlogorsk",
    "vilejka", "vitebsk", "volkovysk", "volozhin", "zaslavl", "zhlobin", "zhodino",
)
WEEKEND_CATEGORY_SLUGS = {
    "odnokomnatnye",
    "dvuhkomnatnye",
    "trehkomnatnye",
    "mnogokomnatnye",
    "studii",
    "kvartiry",
    "na-sutki",
}


# «продана», «сдана», «снято с продажи» - объявление уже неактуально
DEAD_LISTING_RE = re.compile(r"продан[ао]|сдан[ао]|снят[оа] с|больше не сда", re.IGNORECASE)

WEEKEND_SECTIONS: dict[str, dict[str, str]] = {
    "kupit-kvartiru": {"deal_type": "sale", "property_type": "apartment", "price_unit": "total"},
    "kvartiry-na-sutki": {"deal_type": "rent_daily", "property_type": "apartment", "price_unit": "day"},
    "arenda-kvartir-na-dlitelniy-srok": {
        "deal_type": "rent_long",
        "property_type": "apartment",
        "price_unit": "month",
    },
    "homestead": {"deal_type": "rent_daily", "property_type": "house", "price_unit": "day"},
}


def weekend_cards(page: str) -> list[str]:
    return re.findall(r'<article class="city-listing-card[^"]*">(.*?)</article>', page, re.S)


def weekend_card_url(block: str) -> str | None:
    found = re.search(r'<a class="city-listing-card__link[^"]*" href="([^"]+)"', block)
    return html.unescape(found.group(1)) if found else None


def weekend_price(block: str) -> float | None:
    prices = re.search(r'city-listing-card__prices.*?</div>', block, re.S)
    if not prices:
        return None
    strong = re.search(r"<strong[^>]*>([^<]+)</strong>", prices.group(0))
    if not strong:
        return None
    text = html.unescape(strong.group(1))
    number = re.sub(r"[^\d]", "", text.split("BYN")[0])
    return to_float(number) if number else None


def weekend_details(block: str) -> dict[str, str]:
    details: dict[str, str] = {}
    for icon, value in re.findall(
        r'city-listing-card__detail[^>]*>\s*<span class="material-icons"[^>]*>(\w+)</span>\s*<span>([^<]*)</span>',
        block,
    ):
        details.setdefault(icon, html.unescape(value).strip())
    return details


def weekend_photos(block: str, limit: int = MAX_PHOTOS) -> list[str]:
    found = re.search(r'data-listing-gallery="([^"]+)"', block)
    if not found:
        return []
    try:
        payload = json.loads(html.unescape(found.group(1)))
    except json.JSONDecodeError:
        return []
    photos: list[str] = []
    for raw in payload.get("photos") or []:
        url = str(raw)
        if url.startswith("//"):
            url = "https:" + url
        if url.startswith("http") and url not in photos and not is_junk_photo(url):
            photos.append(url)
    return photos[:limit]


def parse_weekend_card(block: str, url: str, section: str) -> RawItem | None:
    config = WEEKEND_SECTIONS[section]
    price = weekend_price(block)
    if not price:
        return None
    title_found = re.search(r'city-listing-card__title[^>]*>([^<]+)</h3>', block)
    title = clean_text(html.unescape(title_found.group(1))) if title_found else ""
    address_found = re.search(r'city-listing-card__address[^>]*>.*?<span>([^<]*)</span>', block, re.S)
    address = clean_text(html.unescape(address_found.group(1))) if address_found else ""
    city = None
    street = address
    if address:
        head, _, tail = address.partition(",")
        city = resolve_city(head.strip())
        if city:
            street = tail.strip()
    if not city:
        return None

    details = weekend_details(block)
    rooms = None
    if bed := details.get("bed"):
        if "студи" in bed.lower():
            rooms = 0
        elif found := re.search(r"(\d+)", bed):
            rooms = int(found.group(1))
    area = None
    if raw_area := details.get("crop_free"):
        if found := re.search(r"([\d\s,]+)", raw_area):
            area = to_float(found.group(1).replace(" ", "").replace(",", "."))
    floor = None
    total_floors = None
    if raw_floor := details.get("layers"):
        numbers = re.findall(r"\d+", raw_floor)
        if len(numbers) >= 2:
            floor, total_floors = int(numbers[0]), int(numbers[1])
        elif numbers:
            floor = int(numbers[0])

    description_found = re.search(r'city-listing-card__description[^>]*>(.*?)</p>', block, re.S)
    description = clean_text(re.sub(r"<[^>]+>", " ", description_found.group(1))) if description_found else ""

    unit = config["price_unit"]
    unit_text = {"day": "сутки", "month": "мес.", "total": ""}[unit]
    text_parts = [
        title or f"Объявление, {city}",
        f"Адрес: {address}" if address else "",
        f"Город: {city}",
        f"Цена: {price:.0f} BYN{'/' + unit_text if unit_text else ''}",
        description,
    ]
    return RawItem(
        source="weekend",
        source_id=f"weekend-{url.rstrip('/').rsplit('/', 1)[-1]}",
        source_url=url,
        city_hint=city,
        text="\n".join(part for part in text_parts if part),
        photos=weekend_photos(block),
        extra={
            "deal_type": config["deal_type"],
            "property_type": config["property_type"],
            "price_unit": unit,
            "price": price,
            "rooms": rooms,
            "area": area,
            "floor": floor,
            "total_floors": total_floors,
            "address": street or None,
            "city": city,
            "title": title,
            "description": description,
        },
    )


def enrich_weekend_detail(session: requests.Session, item: RawItem, url: str) -> bool:
    response = http_get(session, url)
    if response is None:
        return False
    page = response.text
    for raw in re.findall(r'href="tel:([^"]+)"', page):
        phone = norm_phone(raw)
        if phone:
            item.phone = phone
            break
    if not item.phone:
        return False

    description_found = re.search(r'<meta name="description" content="([^"]*)"', page)
    if description_found:
        description = clean_text(html.unescape(description_found.group(1))).rstrip(".")
        # мета-описание часто шаблонное («Weekend.by - аренда и продажа...»), тогда оставляем текст карточки
        boilerplate = "weekend.by" in description.lower() or "аренда и продажа недвижимости" in description.lower()
        if description and not boilerplate:
            item.extra["description"] = description

    best: dict[str, tuple[int, str]] = {}
    for found in re.finditer(
        r"((?:https:)?//storage\.weekend\.by/cache/[\w\-./]+\.[a-z]{3,4}\?[^\"'\s)<>]+)",
        page,
    ):
        photo = html.unescape(found.group(1))
        if photo.startswith("//"):
            photo = "https:" + photo
        if is_junk_photo(photo):
            continue
        name = photo.split("?")[0].rsplit("/", 1)[-1]
        width_found = re.search(r"[?&]w=(\d+)", photo)
        width = int(width_found.group(1)) if width_found else 0
        if name not in best or width > best[name][0]:
            best[name] = (width, photo)
    if best:
        item.photos = [photo for _, photo in best.values()][:MAX_PHOTOS]
    return True


CONTACT_NOISE = re.compile(r"(https?://\S+|www\.\S+|t\.me/\S+|@\w{3,}|\+?375[\d\s\-()]{7,})", re.I)
PLATFORM_NOISE = re.compile(
    r"\b(domovita(?:\.by)?|weekend\.by|realt\.by|onliner(?:\.by)?|kufar(?:\.by)?|gohome\.by"
    r"|posutki\.by|praca\.by|anika\.by|vne\.by|doska\.by|ibiz\.by"
    r"|домовит\w*|куфар\w*|онлайнер\w*|реалт\w*|гоум\w*)\b",
    re.I,
)
CALL_ONLY = re.compile(r"^(звоните|звонить|пишите|контакты|телефон|тел|whatsapp|viber|telegram)[\s.!:,]*$", re.I)
TEXT_SWAPS: tuple[tuple[re.Pattern[str], tuple[str, ...]], ...] = (
    (re.compile(r"\bнедалеко от\b", re.I), ("рядом с", "вблизи")),
    (re.compile(r"\bв шаговой доступности\b", re.I), ("рядом", "неподалёку")),
    (re.compile(r"\bимеется\b", re.I), ("есть", "в наличии")),
    (re.compile(r"\bтакже\b", re.I), ("к тому же", "плюс")),
    (re.compile(r"\bочень\b", re.I), ("довольно", "весьма")),
    (re.compile(r"\bсвежий ремонт\b", re.I), ("ремонт сделан недавно", "новый ремонт")),
    (re.compile(r"(?<!возможен )\bторг\b(?!\s+уместен)", re.I), ("возможен торг", "торг уместен")),
    (re.compile(r"\bможно с животными\b", re.I), ("проживание с животными разрешено", "животные допускаются")),
    (re.compile(r"\bзвоните\b", re.I), ("звоните", "уточняйте по телефону")),
)


def uniquify_text(text: str, key: str) -> str:
    """Меняет порядок предложений и часть формулировок: текст остается тем же по смыслу, но не дословной копией."""
    seed = int(hashlib.md5(key.encode("utf-8")).hexdigest()[:8], 16)
    clean = CONTACT_NOISE.sub(" ", text or "")
    clean = PLATFORM_NOISE.sub(" ", clean)
    clean = re.sub(r"\b(?:м\.?\s?кв\.?|кв\.?\s?м\.?|м2|м\^2)\b", "м²", clean, flags=re.I)
    clean = re.sub(r"\s+([,.;:!?])", r"\1", clean)
    clean = re.sub(r"\s{2,}", " ", clean).strip()
    sentences = [part.strip() for part in re.split(r"(?<=[.!?])\s+", clean) if part.strip()]
    # после чистки остаются обрубки вида "Звоните." - без номера они не нужны
    sentences = [part for part in sentences if not CALL_ONLY.match(part)]
    if len(sentences) >= 3:
        shift = seed % len(sentences)
        sentences = sentences[shift:] + sentences[:shift]
    result = " ".join(sentences)
    for index, (pattern, options) in enumerate(TEXT_SWAPS):
        if (seed + index) % 3:
            continue
        result = pattern.sub(options[(seed + index) % len(options)], result, count=1)
    result = re.sub(r"\s{2,}", " ", result).strip()
    if result and result[-1] not in ".!?":
        result += "."
    parts = re.split(r"(?<=[.!?])\s+", result)
    parts = [part[:1].upper() + part[1:] if part else part for part in parts]
    return " ".join(parts)


def weekend_prebuilt(item: RawItem) -> dict[str, Any]:
    extra = item.extra
    title = str(extra.get("title") or "").strip()
    address = str(extra.get("address") or "").strip()
    looks_like_address = not any(
        word in title.lower() for word in ("квартир", "дом", "студи", "усадьб", "коттедж", "апарт", "комнат")
    )
    if not title or looks_like_address:
        if extra.get("property_type") == "house":
            prefix = "Дом на сутки"
        elif extra.get("deal_type") == "sale":
            prefix = "Продажа квартиры"
        elif extra.get("deal_type") == "rent_daily":
            prefix = "Квартира на сутки"
        else:
            prefix = "Квартира на длительный срок"
        title = f"{prefix}, {address}" if address else f"{prefix}, {extra.get('city') or ''}"
    description = uniquify_text(str(extra.get("description") or "").strip(), item.source_id)
    return {
        "keep": True,
        "type": "apartment",
        "title": clamp(title, 5, 120),
        "description": clamp(description, 0, 3500),
        "city": extra.get("city"),
        "rooms": extra.get("rooms"),
        "area": extra.get("area"),
        "floor": extra.get("floor"),
        "total_floors": extra.get("total_floors"),
        "price": extra.get("price"),
        "price_unit": extra.get("price_unit"),
        "deal_type": extra.get("deal_type"),
        "property_type": extra.get("property_type"),
        "address": extra.get("address"),
        "contact_phone": item.phone,
    }


def weekend_city_window(size: int) -> list[str]:
    """Города weekend.by для текущего прогона помимо Минска: по кругу каждые два часа."""
    slugs = [slug for slug in WEEKEND_CITIES if slug != "minsk"]
    if not slugs or size <= 0:
        return []
    start = (int(time.time() // 7200) * size) % len(slugs)
    return (slugs[start:] + slugs[:start])[:size]


def collect_weekend(session: requests.Session, per_section: int = 6, towns: int = 2) -> list[RawItem]:
    items: list[RawItem] = []
    sections = list(WEEKEND_SECTIONS)
    shift = int(time.time() // 3600) % len(sections)
    # выдача у weekend.by без пагинации в HTML, поэтому каждый прогон смотрит свой
    # кусок первой страницы: за сутки обходим всю страницу, а не одни и те же 6 карточек
    manual = os.environ.get("WEEKEND_OFFSET", "").strip()
    offset = int(manual) if manual.isdigit() else (int(time.time() // 3600) // len(sections)) % 7 * per_section
    for city in ["minsk", *weekend_city_window(towns)]:
        # В небольших городах карточек мало: половины дневной нормы хватает,
        # а освободившиеся запросы уходят другим городам.
        cap = per_section if city == "minsk" else max(2, per_section // 2)
        for section in sections[shift:] + sections[:shift]:
            response = http_get(session, f"https://weekend.by/{city}/{section}")
            if response is None:
                continue
            cards = weekend_cards(response.text)
            if len(cards) > offset:
                cards = cards[offset:] + cards[:offset]
            added = 0
            for block in cards:
                if added >= cap:
                    break
                path = weekend_card_url(block)
                if not path or not path.startswith(f"/{city}/{section}/"):
                    continue
                url = "https://weekend.by" + path
                item = parse_weekend_card(block, url, section)
                if item is None:
                    continue
                headline = str(item.extra.get("title") or "").strip()
                if headline and DEAD_LISTING_RE.search(headline):
                    continue
                if not enrich_weekend_detail(session, item, url):
                    continue
                item.extra["prebuilt"] = weekend_prebuilt(item)
                items.append(item)
                added += 1
                time.sleep(0.4)
            log(f"  weekend {city}/{section}: {added} из {len(cards)} карточек")
            time.sleep(0.4)
    return items


# ------------------------------------------------------------------------ Posutki.by

POSUTKI_SITE_PHONE = "375333556699"


def parse_posutki_detail(page: str, url: str) -> RawItem | None:
    title_found = re.search(r'<meta property="og:title" content="([^"]*)"', page)
    if not title_found:
        return None
    title = clean_text(html.unescape(title_found.group(1)))

    price = None
    if found := re.search(r"от\s*([\d\s\u00a0]+)\s*р", title):
        price = to_float(re.sub(r"[^\d]", "", found.group(1)))
    if not price:
        return None

    rooms = None
    if found := re.search(r"(\d)-к\s+квартир", title):
        rooms = int(found.group(1))
    elif "студи" in title.lower():
        rooms = 1

    area = None
    if found := re.search(r"(\d+[.,]?\d*)\s*м²", title):
        area = to_float(found.group(1).replace(",", "."))

    address_part = ""
    if found := re.search(r"по адресу\s+(.+?)(?:,\s*от\s|$)", title):
        address_part = found.group(1)
    parts = [clean_text(part) for part in address_part.split(",")]
    city = None
    district = None
    street: list[str] = []
    for part in parts:
        if not part:
            continue
        if resolve_city(part):
            city = resolve_city(part)
        elif "р-н" in part:
            district = part
        else:
            street.append(part)
    if not city:
        return None
    address = ", ".join(street) or None

    floor = None
    total_floors = None
    plain = re.sub(r"<[^>]+>", " ", page)
    plain = re.sub(r"\s+", " ", plain)
    if found := re.search(r"Этаж\s+(\d+)\s+из\s+(\d+)", plain):
        floor = int(found.group(1))
        total_floors = int(found.group(2))

    photos: list[str] = []
    for found in re.finditer(
        r"https://posutki\.by/uploads/properties/[\w\-.]+\.(?:webp|jpe?g|png)", page
    ):
        if found.group(0) not in photos:
            photos.append(found.group(0))

    phone = None
    for raw in re.findall(r"\+?375\d{9}", page):
        if raw.lstrip("+") != POSUTKI_SITE_PHONE:
            phone = norm_phone(raw)
            break

    description = ""
    if found := re.search(r'<meta name="description" content="([^"]*)"', page):
        description = clean_text(html.unescape(found.group(1)))
        description = re.sub(r"\s*Смотрите на Посутки\.by\s*$", "", description)

    text_parts = [
        title,
        f"Адрес: {address}" if address else "",
        f"Район: {district}" if district else "",
        f"Город: {city}",
        f"Цена: {price:.0f} BYN/сутки",
        description,
    ]
    listing_id = url.rstrip("/").rsplit("/", 1)[-1]
    return RawItem(
        source="posutki",
        source_id=f"posutki-{listing_id}",
        source_url=url,
        city_hint=city,
        text="\n".join(part for part in text_parts if part),
        photos=photos[:MAX_PHOTOS],
        phone=phone,
        extra={
            "type": "apartment",
            "rooms": rooms,
            "area": area,
            "floor": floor,
            "total_floors": total_floors,
            "price": price,
            "price_unit": "day",
            "address": address,
            "district": district,
        },
    )


def collect_posutki(session: requests.Session, limit: int = 40) -> list[RawItem]:
    response = http_get(session, "https://posutki.by/sitemap.xml")
    if response is None:
        return []
    urls = re.findall(r"<loc>(https://posutki\.by/kvartiry/\d+/?)</loc>", response.text)
    if not urls:
        return []
    start = (int(time.time() // 3600) * limit) % len(urls)
    window = (urls[start:] + urls[:start])[:limit]
    items: list[RawItem] = []
    for url in window:
        detail = http_get(session, url)
        if detail is None:
            continue
        item = parse_posutki_detail(detail.text, url)
        if item:
            items.append(item)
        time.sleep(0.35)
    log(f"  posutki: {len(items)} from {len(window)} pages")
    return items


# ------------------------------------------------------------------- Domovita.by

DOMOVITA_CITY_SLUGS: dict[str, list[str]] = {
    "Барановичи": ["baranovichi"],
    "Барань": ["baran"],
    "Белоозёрск": ["beloozersk"],
    "Белыничи": ["belynichi"],
    "Березино": ["berezino"],
    "Берёза": ["bereza"],
    "Бешенковичи": ["beshenkovichi"],
    "Борисов": ["borisov"],
    "Брагин": ["bragin"],
    "Браслав": ["braslav"],
    "Брест": ["brest"],
    "Буда-Кошелёво": ["buda-koshelevo"],
    "Быхов": ["byhov"],
    "Верхнедвинск": ["verhnedvinsk"],
    "Витебск": ["vitebsk"],
    "Воложин": ["volozhin"],
    "Ганцевичи": ["gancevichi"],
    "Глубокое": ["glubokoe"],
    "Глуск": ["glusk"],
    "Гомель": ["gomel"],
    "Горки": ["gorki"],
    "Городок": ["gorodok"],
    "Гродно": ["grodno"],
    "Дзержинск": ["dzerzhinsk"],
    "Докшицы": ["dokshicy"],
    "Дрибин": ["dribin"],
    "Дрогичин": ["drogichin"],
    "Ельск": ["elsk"],
    "Жабинка": ["zhabinka"],
    "Житковичи": ["zhitkovichi"],
    "Жлобин": ["zhlobin"],
    "Жодино": ["zhodino"],
    "Заславль": ["zaslavl"],
    "Зельва": ["zelva"],
    "Иваново": ["ivanovo"],
    "Ивацевичи": ["ivacevichi"],
    "Калинковичи": ["kalinkovichi"],
    "Каменец": ["kamenec"],
    "Клецк": ["kleck"],
    "Кобрин": ["kobrin"],
    "Копыль": ["kopyl"],
    "Кореличи": ["korelichi"],
    "Коссово": ["kossovo"],
    "Костюковичи": ["kostyukovichi"],
    "Кричев": ["krichev"],
    "Крупки": ["krupki"],
    "Лельчицы": ["lelchicy"],
    "Лепель": ["lepel"],
    "Лида": ["lida"],
    "Лиозно": ["liozno"],
    "Лоев": ["loev"],
    "Лунинец": ["luninec"],
    "Малорита": ["malorita"],
    "Марьина Горка": ["marina-gorka"],
    "Микашевичи": ["mikashevichi"],
    "Минск": ["minsk"],
    "Миоры": ["miory"],
    "Мир": ["mir"],
    "Могилёв": ["mogilev"],
    "Мозырь": ["mozyr"],
    "Молодечно": ["molodechno"],
    "Мосты": ["mosty"],
    "Мстиславль": ["mstislavl"],
    "Мядель": ["myadel"],
    "Несвиж": ["nesvizh"],
    "Новогрудок": ["novogrudok"],
    "Новолукомль": ["novolukoml"],
    "Новополоцк": ["novopolock"],
    "Орша": ["orsha"],
    "Осиповичи": ["osipovichi"],
    "Островец": ["ostrovec"],
    "Петриков": ["petrikov"],
    "Пинск": ["pinsk"],
    "Плещеницы": ["pleschenicy"],
    "Полоцк": ["polock"],
    "Поставы": ["postavy"],
    "Пружаны": ["pruzhany"],
    "Речица": ["rechica"],
    "Рогачёв": ["rogachev"],
    "Россоны": ["rossony"],
    "Светлогорск": ["svetlogorsk"],
    "Сенно": ["senno"],
    "Скидель": ["skidel"],
    "Славгород": ["slavgorod"],
    "Слоним": ["slonim"],
    "Слуцк": ["sluck"],
    "Смиловичи": ["smilovichi"],
    "Смолевичи": ["smolevichi"],
    "Сморгонь": ["smorgon"],
    "Солигорск": ["soligorsk"],
    "Старые Дороги": ["starye-dorogi"],
    "Столин": ["stolin"],
    "Толочин": ["tolochin"],
    "Узда": ["uzda"],
    "Ушачи": ["ushachi"],
    "Фаниполь": ["fanipol"],
    "Чаусы": ["chausy"],
    "Чашники": ["chashniki"],
    "Червень": ["cherven"],
    "Чериков": ["cherikov"],
    "Чечерск": ["chechersk"],
    "Шарковщина": ["sharkovschina"],
    "Шклов": ["shklov"],
    "Щучин": ["schuchin"],
}
# Продажа и аренда разбиты на разделы по комнатности: базовая выдача отдаёт
# только первые страницы, а разделы дают другие объявления при том же бюджете запросов.
DOMOVITA_SALE_SECTIONS = ("flats", "1-room-flats", "2-room-flats", "3-room-flats", "4-room-flats", "flats-from-owner")
DOMOVITA_RENT_SECTIONS = ("flats", "1-room-flats", "2-room-flats", "3-room-flats", "flats-from-owner")


def same_city(value: str, city: str) -> bool | None:
    """True/False - совпадает ли город; None - в тексте города нет вовсе."""
    haystack = normalize_city_text(value)
    needle = normalize_city_text(city)
    if not haystack or not needle:
        return None
    if needle in haystack:
        return True
    return False


def normalize_city_text(value: str) -> str:
    return re.sub(r"\s+", " ", (value or "").replace("ё", "е").replace("Ё", "Е")).strip().lower()


TOWNS_FILE = Path(__file__).resolve().parent.parent / "src" / "data" / "towns.json"


def register_domovita_towns() -> int:
    """Дополняет список городов населёнными пунктами из карты сайта Domovita."""
    try:
        rows = json.loads(TOWNS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    added = 0
    for row in rows if isinstance(rows, list) else []:
        name = str(row.get("name") or "").strip()
        slug = str(row.get("slug") or "").strip()
        if not name or not slug:
            continue
        lat, lon = row.get("lat"), row.get("lon")
        if name not in CITIES and isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            CITIES[name] = City(name, float(lat), float(lon), 0.05, 0.08)
            added += 1
        slugs = DOMOVITA_CITY_SLUGS.setdefault(name, [])
        if slug not in slugs:
            slugs.append(slug)
        CITY_ALIASES.setdefault(name.lower(), name)
        CITY_ALIASES.setdefault(slug, name)
    return added


TOWN_KIND_ORDER = {"г.": 0, "гп.": 1, "пгт.": 1, "рп.": 2, "п.": 2, "аг.": 3, "д.": 4, "": 5}

REALT_REGION_SLUGS = {
    "Брестская область": "brest-region",
    "Витебская область": "vitebsk-region",
    "Гомельская область": "gomel-region",
    "Гродненская область": "grodno-region",
    "Могилевская область": "mogilev-region",
    "Могилёвская область": "mogilev-region",
}


def town_entries() -> list[dict[str, str]]:
    """Населённые пункты из towns.json: сначала города, потом посёлки и деревни."""
    try:
        rows = json.loads(TOWNS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    entries = [row for row in rows if isinstance(row, dict)] if isinstance(rows, list) else []
    entries = [row for row in entries if str(row.get("slug") or "").strip()]
    entries.sort(key=lambda row: (TOWN_KIND_ORDER.get(str(row.get("kind") or ""), 9), str(row.get("name") or "")))
    return entries


def town_rotation(size: int, kinds: Iterable[str] | None = None) -> list[dict[str, str]]:
    """Окно по населённым пунктам: сдвигается каждые два часа, за сутки обходим список."""
    entries = town_entries()
    if kinds is not None:
        allowed = set(kinds)
        entries = [entry for entry in entries if str(entry.get("kind") or "") in allowed]
    if not entries or size <= 0:
        return []
    start = (int(time.time() // 7200) * size) % len(entries)
    return (entries[start:] + entries[:start])[:size]


def town_window(size: int, skip: Iterable[str] = ()) -> list[str]:
    """Slug-и населённых пунктов на прогон (для площадок с единым адресом города)."""
    skipped = set(skip)
    return [
        str(entry["slug"]).strip()
        for entry in town_rotation(size + len(skipped))
        if str(entry["slug"]).strip() not in skipped
    ][:size]


REALT_TOWN_KINDS = ("г.", "гп.", "пгт.", "рп.", "п.")
REALT_REGION_CENTERS = {
    "Брест": "brest-region",
    "Витебск": "vitebsk-region",
    "Гомель": "gomel-region",
    "Гродно": "grodno-region",
    "Могилев": "mogilev-region",
    "Могилёв": "mogilev-region",
}
# Слаги в towns.json — домовитовские: у площадок часть названий пишется иначе.
SITE_SLUG_ALIASES = {
    "bobruyisk": "bobruisk",
    "volkovysk-1": "volkovysk",
    "vileyika": "vileyka",
    "vysokoe-1": "vysokoe",
    "dobrush-1": "dobrush",
    "dyatlovo-1": "dyatlovo",
    "berezovka-1": "berezovka",
    "g-baran": "baran",
}
SITE_SLUG_PREFIXES = "d|ag|rp|np|p|g|h|gp|pgt|gor|pos"


def plain_town_slug(slug: str) -> str:
    """Слаг Domovita -> слаг площадки: снимаем пометки «аг./д.» и хвост -2."""
    value = re.sub(rf"^(?:{SITE_SLUG_PREFIXES})-", "", slug)
    value = re.sub(r"-\d+$", "", value)
    return SITE_SLUG_ALIASES.get(value, value)


def realt_targets(size: int) -> list[tuple[str, str]]:
    """Адреса городов Realt: у областей свой префикс, Минская область живёт на базовом пути."""
    targets: list[tuple[str, str]] = []
    for entry in town_rotation(size, REALT_TOWN_KINDS):
        name = str(entry.get("name") or "")
        slug = plain_town_slug(str(entry["slug"]).strip())
        center = REALT_REGION_CENTERS.get(name)
        if center:
            # Областной центр открывается по адресу области, без слага города.
            targets.append((slug, f"https://realt.by/{center}/rent/flat-for-long/"))
            continue
        region = REALT_REGION_SLUGS.get(str(entry.get("region") or ""))
        base = (
            f"https://realt.by/{region}/rent/flat-for-long/{slug}/"
            if region
            else f"https://realt.by/rent/flat-for-long/{slug}/"
        )
        targets.append((slug, base))
    return targets


def domovita_next_data(page: str) -> dict[str, Any] | None:
    found = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', page, re.S)
    if not found:
        return None
    try:
        return json.loads(found.group(1))
    except ValueError:
        return None


def domovita_phone(value: str | None) -> str | None:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 12 and digits.startswith("375"):
        return f"+{digits}"
    if len(digits) == 10 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 9:
        return f"+375{digits}"
    return None


def domovita_title(
    rooms: int | None,
    deal_type: str,
    city: str,
    address: str | None,
    property_type: str = "apartment",
) -> str:
    if property_type == "house":
        head = {
            "sale": "Продажа дома",
            "rent_long": "Аренда дома",
            "rent_daily": "Дом на сутки",
        }[deal_type]
    else:
        if rooms == 0:
            genitive, nominative = "квартиры-студии", "квартира-студия"
        elif rooms:
            genitive, nominative = f"{rooms}-комнатной квартиры", f"{rooms}-комнатная квартира"
        else:
            genitive, nominative = "квартиры", "квартира"
        head = {
            "sale": f"Продажа {genitive}",
            "rent_long": f"Аренда {genitive}",
            "rent_daily": f"{nominative} на сутки",
        }[deal_type]
    tail = ", ".join(part for part in (city, address) if part)
    return f"{head}, {tail}" if tail else head


def domovita_rooms_from_text(text: str) -> int | None:
    if found := re.search(r"(\d)-комнатн", text):
        return int(found.group(1))
    if "студи" in text.lower():
        return 0
    return None


def domovita_address_from_title(title: str | None, city: str) -> str | None:
    """У посуточных и части объявлений на продажу адрес есть только в заголовке:
    «2-комнатная квартира на сутки, Слуцк, ул. Виленская, д. 63». Отрезаем город и
    нормализуем «д.» в пробел, чтобы адрес совпадал по формату с остальными."""
    parts = [clean_text(part) for part in str(title or "").split(",")]
    if len(parts) < 3:
        return None
    rest = parts[1:]
    for index, part in enumerate(rest):
        if resolve_city(part):
            rest = rest[index + 1 :]
            break
    else:
        rest = rest[1:]
    address = ", ".join(part for part in rest if part)
    address = re.sub(r"\s*,?\s*\bд\.\s*", " ", address)
    address = re.sub(r"\s*,?\s*\bдом\s+", " ", address, flags=re.IGNORECASE)
    address = re.sub(r"\s{2,}", " ", address).strip(" ,")
    if not address or not re.search(r"\d|ул|пер|просп|пр-т|наб|б-р|ш\.|пл|тракт|мкр", address, re.IGNORECASE):
        return None
    return address


def domovita_detail(session: requests.Session, url: str, limit_chars: int = 1500) -> dict[str, Any]:
    """Карточка объявления: в выдаче нет адреса, этажа и часто нет текста.

    Данные берём строго из objectData самого объявления: на странице есть ещё
    блок похожих, и регэкспом по всему HTML легко поймать чужое описание.
    """
    page = http_get(session, url)
    if page is None:
        return {}
    match = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page.text, re.S)
    if not match:
        return {}
    try:
        data = json.loads(match.group(1))
    except ValueError:
        return {}
    entry = ((data.get("props") or {}).get("pageProps") or {}).get("objectData")
    if not isinstance(entry, dict):
        return {}
    raw_text = str(entry.get("ads_text") or entry.get("description") or "")
    address_data = entry.get("address") or {}
    street = clean_text(str(address_data.get("street_name") or ""))
    house = str(address_data.get("house_number") or "").strip()
    address = " ".join(part for part in (street, house) if part) or None
    district = clean_text(str((address_data.get("district") or {}).get("name") or ""))
    coords = address_data.get("coords") or {}
    return {
        "text": clean_text(re.sub(r"<[^>]+>", " ", raw_text))[:limit_chars],
        "address": address,
        "district": district.split("/")[0].strip() or None,
        "floor": to_int(entry.get("storey")),
        "total_floors": to_int(entry.get("storeys")),
        "lat": to_float(coords.get("position_x")),
        "lng": to_float(coords.get("position_y")),
    }


def domovita_prebuilt(item: RawItem) -> dict[str, Any]:
    extra = item.extra
    return {
        "keep": True,
        "type": "apartment",
        "title": clamp(str(extra.get("title") or ""), 5, 120),
        "description": uniquify_text(str(extra.get("description") or ""), item.source_id),
        "city": extra.get("city"),
        "rooms": extra.get("rooms"),
        "area": extra.get("area"),
        "floor": extra.get("floor"),
        "total_floors": extra.get("total_floors"),
        "price": extra.get("price"),
        "price_unit": extra.get("price_unit"),
        "deal_type": extra.get("deal_type"),
        "property_type": extra.get("property_type") or "apartment",
        "address": extra.get("address"),
        "district": extra.get("district"),
        "lat": extra.get("lat"),
        "lng": extra.get("lng"),
        "contact_phone": item.phone,
    }


def domovita_detail_text(session: requests.Session, url: str, limit_chars: int = 1500) -> str:
    """Описание есть только на странице объявления, в выдаче его нет."""
    return str(domovita_detail(session, url, limit_chars).get("text") or "")


def domovita_item_from_json(
    entry: dict[str, Any], city_name: str, deal_type: str, property_type: str = "apartment"
) -> RawItem | None:
    url = str(entry.get("url") or "").strip()
    if not url:
        return None
    # Раздел «Дома» на domovita включает участки - их не берём.
    if property_type == "house" and "участ" in str(entry.get("object_type") or "").lower():
        return None
    if deal_type == "rent_daily":
        price = to_float(entry.get("price"))
        currency = str(entry.get("currency") or "BYN").upper()
        if currency != "BYN":
            return None
        photos = [str(photo.get("url")) for photo in entry.get("photos") or [] if photo.get("url")]
        rooms = to_int(entry.get("rooms")) if entry.get("rooms") is not None else domovita_rooms_from_text(
            str(entry.get("title") or "")
        )
        area = to_float(entry.get("area_total"))
        floor = None
        total_floors = None
        district = None
        address = domovita_address_from_title(str(entry.get("title") or ""), city_name)
        phone = domovita_phone(entry.get("phone"))
        description = clean_text(re.sub(r"<[^>]+>", " ", str(entry.get("ads_text") or "")))
        source_id = f"domovita-{entry.get('id')}"
        if same_city(str(entry.get("title") or ""), city_name) is False:
            return None
        city = city_name
        # Даты публикации в выдаче нет, но объявления актуальны - считаем их свежими,
        # иначе они проигрывают сортировку по свежести при ограничении прогона.
        posted_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
    else:
        price = to_float((entry.get("price") or {}).get("BYN"))
        photos = [str(photo.get("url")) for photo in entry.get("photos") or [] if photo.get("url")]
        rooms = to_int(entry.get("rooms"))
        area = to_float((entry.get("area") or {}).get("total"))
        floor = to_int(entry.get("storey"))
        total_floors = to_int(entry.get("storeys"))
        address_data = entry.get("address") or {}
        street = clean_text(str(address_data.get("street_name") or ""))
        house = str(address_data.get("house_number") or "").strip()
        address = " ".join(part for part in (street, house) if part) or None
        if not address:
            address = domovita_address_from_title(str(entry.get("title") or ""), city_name)
        district = clean_text(str((address_data.get("district") or {}).get("name") or ""))
        district = district.split("/")[0].strip() or None
        town = clean_text(str((address_data.get("town") or {}).get("name") or ""))
        if town and same_city(town, city_name) is False:
            return None
        city = resolve_city(town) or city_name
        phones = (entry.get("contacts") or {}).get("phones") or []
        phone = domovita_phone(phones[0]) if phones else None
        description = clean_text(str(entry.get("description") or ""))
        posted_at = str(entry.get("date_reception") or "").replace(" ", "T") or None
        source_id = f"domovita-{entry.get('id')}"

    if not price or price <= 0:
        return None
    if not phone:
        return None

    price_unit = "day" if deal_type == "rent_daily" else ("total" if deal_type == "sale" else "month")
    title = domovita_title(rooms, deal_type, city, address, property_type)
    text_parts = [
        title,
        f"Адрес: {address}" if address else "",
        f"Район: {district}" if district else "",
        f"Город: {city}",
        description,
    ]
    return RawItem(
        source="domovita",
        source_id=source_id,
        source_url=url,
        city_hint=city,
        text="\n".join(part for part in text_parts if part),
        photos=photos[:MAX_PHOTOS],
        phone=phone,
        posted_at=posted_at,
        extra={
            "type": "apartment",
            "title": title,
            "description": description,
            "description_origin": "source" if len(description) >= 80 else None,
            "city": city,
            "rooms": rooms,
            "area": area,
            "floor": floor,
            "total_floors": total_floors,
            "price": price,
            "price_unit": price_unit,
            "deal_type": deal_type,
            "property_type": property_type,
            "address": address,
            "district": district,
        },
    )


def domovita_rent_item(block: str, city_name: str, property_type: str = "apartment") -> RawItem | None:
    found = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', block, re.S)
    if not found:
        return None
    try:
        data = json.loads(found.group(1))
    except ValueError:
        return None
    url = str(data.get("url") or "").strip()
    plain = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", block))
    price = None
    # Якорь на div с ценой: иначе к цене приклеивается номер дома из заголовка («д. 17 756 р./мес.»).
    if match := re.search(r'class="price dropdown-toggle[^"]*"[^>]*>\s*([\d\s\u00a0]+)\s*р\./мес\.', block):
        price = to_float(re.sub(r"\D", "", match.group(1)))
    if not url or not price:
        return None
    phone = domovita_phone(str(data.get("telephone") or "").split(",")[0])
    if not phone:
        return None
    area = None
    if match := re.search(r"<span>([\d.,]+)[\d.,\s/]*м<sup>", block):
        area = to_float(match.group(1).replace(",", "."))
    floor = None
    total_floors = None
    if match := re.search(r"(\d+)\s*этаж из (\d+)", plain):
        floor = int(match.group(1))
        total_floors = int(match.group(2))
    district = None
    if match := re.search(r'fa-map-marker"></i>([^<]+)<', block):
        district = clean_text(match.group(1)).split("/")[0].strip() or None
    address_data = data.get("address") or {}
    address = clean_text(str(address_data.get("streetAddress") or "")) or None
    locality = str(address_data.get("addressLocality") or "")
    if locality and same_city(locality, city_name) is False:
        return None
    city = resolve_city(locality) or city_name
    rooms = to_int(data.get("numberOfRooms"))
    if rooms is None:
        rooms = domovita_rooms_from_text(str(data.get("name") or ""))
    description = clean_text(str(data.get("description") or ""))
    photos: list[str] = []
    for photo in re.findall(r'data-url-img="([^"]+)"', block):
        if photo.startswith("http") and photo not in photos:
            photos.append(photo)
    if not photos:
        image = (data.get("image") or {}).get("url")
        if image:
            photos.append(str(image))
    title = domovita_title(rooms, "rent_long", city, address, property_type)
    text_parts = [title, f"Адрес: {address}" if address else "", f"Город: {city}", description]
    return RawItem(
        source="domovita",
        source_id=f"domovita-{url.rstrip('/').rsplit('/', 1)[-1]}",
        source_url=url,
        city_hint=city,
        text="\n".join(part for part in text_parts if part),
        photos=photos[:MAX_PHOTOS],
        phone=phone,
        extra={
            "type": "apartment",
            "title": title,
            "description": description,
            "description_origin": "source" if len(description) >= 80 else None,
            "city": city,
            "rooms": rooms,
            "area": area,
            "floor": floor,
            "total_floors": total_floors,
            "price": price,
            "price_unit": "month",
            "deal_type": "rent_long",
            "property_type": property_type,
            "address": address,
            "district": district,
        },
    )


DOMOVITA_HOUSE_PAGES = 4

# Города, где у Domovita есть дома: их разделы обходим каждый прогон по кругу,
# остальные города идут в резерве, чтобы не занимать бюджет квартирами.
DOMOVITA_HOUSE_CITIES = (
    "Минск",
    "Гомель",
    "Могилёв",
    "Витебск",
    "Брест",
    "Гродно",
    "Бобруйск",
    "Барановичи",
    "Борисов",
    "Пинск",
    "Орша",
    "Мозырь",
    "Солигорск",
    "Новополоцк",
    "Лида",
    "Молодечно",
    "Жодино",
    "Светлогорск",
    "Речица",
    "Жлобин",
)


# Карточка выдачи: у квартир это <div>, у домов - <a>, поэтому тег не фиксируем.
DOMOVITA_FOUND_ITEM_RE = re.compile(r'<[a-z]+\b[^>]*class="found_item[^"]*"[^>]*>')


def collect_domovita(
    session: requests.Session,
    cities: Iterable[City],
    pages: int = 1,
    per_section: int = 8,
    budget: int = 400,
    warm_cities: Iterable[str] = (),
    deadline_seconds: float = 600,
) -> list[RawItem]:
    warm = set(warm_cities)
    per_city: list[list[tuple[str, str, City, str]]] = []
    for city in cities:
        sections: list[tuple[str, str, City, str]] = []
        for slug in DOMOVITA_CITY_SLUGS.get(city.name) or ():
            sections += [
                ("rent_long", "apartment", city, f"https://domovita.by/{slug}/flats/rent"),
                ("rent_daily", "apartment", city, f"https://domovita.by/travel/{slug}/flats"),
                ("sale", "apartment", city, f"https://domovita.by/{slug}/flats/sale"),
                # Дома: у площадки отдельные разделы, объявлений там мало, но они
                # наполняют наши разделы «Продажа домов» и «Аренда домов».
                ("rent_long", "house", city, f"https://domovita.by/{slug}/houses/rent"),
                ("sale", "house", city, f"https://domovita.by/{slug}/houses/sale"),
            ]
            if city.name in ONLINER_CITIES and (not warm or city.name in warm):
                sections += [
                    ("sale", "apartment", city, f"https://domovita.by/{slug}/{name}/sale")
                    for name in DOMOVITA_SALE_SECTIONS[1:]
                ]
                sections += [
                    ("rent_long", "apartment", city, f"https://domovita.by/{slug}/{name}/rent")
                    for name in DOMOVITA_RENT_SECTIONS[1:]
                ]
        if sections:
            per_city.append(sections)
    # Города идут подряд, внутри города - аренда, посуточно, продажа: за прогон
    # успеваем взять все три типа по нескольким городам.
    flat_tasks = [t for sections in per_city for t in sections if t[1] == "apartment"]
    house_tasks = [t for sections in per_city for t in sections if t[1] == "house"]
    cold_tasks = [t for t in flat_tasks if t[2].name not in warm]
    warm_tasks = [t for t in flat_tasks if t[2].name in warm]
    if not cold_tasks and not warm_tasks and not house_tasks:
        return []
    # Шаг сдвига равен числу разделов за прогон: каждый следующий прогон
    # продолжает с того места, где остановился предыдущий. Города без объявлений
    # на сайте идут первыми, чтобы новые города наполнялись сразу.
    step = max(budget // max(per_section, 1), 1)
    if warm_tasks:
        shift = (int(time.time() // 7200) * step) % len(warm_tasks)
        warm_tasks = warm_tasks[shift:] + warm_tasks[:shift]
    tasks = cold_tasks + warm_tasks
    # Дома ставим в начало прогона и не больше четверти бюджета: разделов домов
    # много, но объявлений в них мало, а квартирные разделы ждать не должны.
    house_quota = max(2, step // 4)
    house_main = [t for t in house_tasks if t[2].name in DOMOVITA_HOUSE_CITIES]
    house_rest = [t for t in house_tasks if t[2].name not in DOMOVITA_HOUSE_CITIES]
    if house_main:
        house_shift = (int(time.time() // 7200) * house_quota) % len(house_main)
        house_main = house_main[house_shift:] + house_main[:house_shift]
    tasks = (house_main + house_rest)[:house_quota] + tasks

    items: list[RawItem] = []
    seen: set[str] = set()
    detail_fetches = 0
    started = time.monotonic()
    dead_sections = 0
    for deal_type, property_type, city, base in tasks:
        if len(items) >= budget:
            break
        if time.monotonic() - started > deadline_seconds:
            log(f"  domovita: стоп по времени, взято {len(items)}")
            break
        entries: list[RawItem] = []
        answered = False
        # Продажа домов разложена на страницы, а первые карточки всегда одни и те же:
        # сдвигаем стартовую страницу, чтобы за сутки обойти весь список города.
        page_offset = 0
        if property_type == "house" and deal_type == "sale" and pages == 1:
            page_offset = int(time.time() // 7200) % DOMOVITA_HOUSE_PAGES
        for page_no in range(1 + page_offset, max(1, pages) + 1 + page_offset):
            url = base if page_no == 1 else f"{base}?page={page_no}"
            response = http_get(session, url)
            if response is None:
                break
            answered = True
            if deal_type == "rent_long":
                # У карточек домов перед классом стоят другие атрибуты,
                # поэтому режем по самому классу, а не по началу тега.
                for block in DOMOVITA_FOUND_ITEM_RE.split(response.text)[1:]:
                    parsed = domovita_rent_item(block, city.name, property_type)
                    if parsed:
                        entries.append(parsed)
            else:
                data = domovita_next_data(response.text)
                if data is None:
                    break
                page_props = (data.get("props") or {}).get("pageProps") or {}
                ssr = page_props.get("listingCardsFromSSR") or page_props.get("listingItemsFromSSR") or {}
                for entry in ssr.get("items") or []:
                    parsed = domovita_item_from_json(entry, city.name, deal_type, property_type)
                    if parsed:
                        entries.append(parsed)
            if len(entries) >= per_section:
                break
            time.sleep(0.3)
        added = 0
        for entry in entries:
            if added >= per_section or len(items) >= budget:
                break
            if entry.source_id in seen:
                continue
            seen.add(entry.source_id)
            # В выдаче нет адреса, этажа и часто текста: добираем их со страницы
            # объявления, пока не кончился бюджет запросов на прогон.
            needs_detail = not entry.extra.get("address") or len(str(entry.extra.get("description") or "")) < 80
            if needs_detail and detail_fetches < DOMOVITA_DETAIL_BUDGET:
                detail_fetches += 1
                detail = domovita_detail(session, entry.source_url)
                time.sleep(0.5)
                if detail:
                    address = entry.extra.get("address") or detail.get("address")
                    if address:
                        entry.extra["address"] = address
                        entry.extra["title"] = domovita_title(
                            to_int(entry.extra.get("rooms")),
                            str(entry.extra.get("deal_type") or ""),
                            str(entry.extra.get("city") or ""),
                            address,
                            str(entry.extra.get("property_type") or "apartment"),
                        )
                    entry.extra["district"] = entry.extra.get("district") or detail.get("district")
                    entry.extra["lat"] = entry.extra.get("lat") or detail.get("lat")
                    entry.extra["lng"] = entry.extra.get("lng") or detail.get("lng")
                    entry.extra["floor"] = entry.extra.get("floor") or detail.get("floor")
                    entry.extra["total_floors"] = entry.extra.get("total_floors") or detail.get("total_floors")
                    if len(str(entry.extra.get("description") or "")) < 80 and len(detail.get("text") or "") >= 80:
                        entry.extra["description"] = detail["text"]
                        entry.extra["description_origin"] = "source"
                    entry.text = "\n".join(
                        part
                        for part in (
                            str(entry.extra.get("title") or ""),
                            f"Адрес: {entry.extra['address']}" if entry.extra.get("address") else "",
                            f"Район: {entry.extra['district']}" if entry.extra.get("district") else "",
                            f"Город: {entry.extra.get('city') or ''}",
                            str(entry.extra.get("description") or ""),
                        )
                        if part
                    )
            if not (entry.text or "").strip():
                entry.text = domovita_detail_text(session, entry.source_url)
                time.sleep(0.5)
            entry.extra["prebuilt"] = domovita_prebuilt(entry)
            items.append(entry)
            added += 1
        # Считаем только квартирные разделы: у домов в части городов разделов нет,
        # и 404 на них не должен останавливать прогон.
        if property_type == "apartment":
            dead_sections = 0 if answered else dead_sections + 1
        if dead_sections >= 6:
            log("  domovita: площадка не отвечает, останавливаюсь")
            break
    log(f"  domovita: {len(items)} из {min(len(tasks), budget // max(per_section, 1))} разделов")
    return items


# Сколько карточек объявлений за прогон догружать, чтобы достать адрес, этаж и текст.
DOMOVITA_DETAIL_BUDGET = int(os.environ.get("DOMOVITA_DETAIL_BUDGET", "120"))

KNOWN_REFRESH_SLOTS = 8


def refresh_slot(source_id: str) -> int:
    return int(hashlib.sha1(source_id.encode("utf-8")).hexdigest(), 16) % KNOWN_REFRESH_SLOTS


KNOWN_TABLES: tuple[tuple[str, str | None], ...] = (
    ("apartments", "price"),
    ("services", "price_from"),
    ("local_deals", None),
)
# сколько известных объявлений продлевать за прогон: это дешёвые запросы без модели
REFRESH_PER_RUN = 200


def drop_known(
    sb: "Supabase", items: list[RawItem]
) -> tuple[list[RawItem], list[tuple[RawItem, dict[str, Any]]], int]:
    """Делит находки на новые и уже сохранённые.

    Новые идут в разбор, известные только продлеваются. Раньше известные тоже гоняли
    через модель, чтобы обновить дату, и это была основная статья расходов на ИИ.
    """
    if not items:
        return items, [], 0
    known: dict[tuple[str, str], dict[str, Any]] = {}
    ids = [item.source_id for item in items]
    for table, price_column in KNOWN_TABLES:
        columns = "id,source,source_id" + (f",{price_column}" if price_column else "")
        for start in range(0, len(ids), 100):
            chunk = '","'.join(ids[start : start + 100])
            try:
                rows = sb.get(
                    table,
                    {"select": columns, "source_id": f'in.("{chunk}")', "limit": "1000"},
                )
            except Exception as error:  # noqa: BLE001 - без проверки просто сохраним всё
                log(f"  ! known check {table}: {error}")
                return items, [], 0
            for row in rows:
                key = (str(row.get("source") or ""), str(row.get("source_id") or ""))
                known[key] = {**row, "_table": table, "_price_column": price_column}
    slot = int(time.time() // 3600) % KNOWN_REFRESH_SLOTS
    kept: list[RawItem] = []
    refresh: list[tuple[RawItem, dict[str, Any]]] = []
    for item in items:
        row = known.get((item.source, item.source_id))
        if row is None:
            kept.append(item)
        elif refresh_slot(item.source_id) == slot:
            refresh.append((item, row))
    return kept, refresh, len(items) - len(kept) - len(refresh)


def refresh_known(
    sb: "Supabase",
    pairs: list[tuple[RawItem, dict[str, Any]]],
    dry_run: bool,
    limit: int = REFRESH_PER_RUN,
) -> int:
    """Продлевает известные объявления без ИИ: меняются дата, флаг и цена."""
    if dry_run:
        return 0
    stamp = now_utc().isoformat()
    done = 0
    for item, row in pairs[:limit]:
        patch: dict[str, Any] = {
            "created_at": stamp,
            "updated_at": stamp,
            "is_active": True,
            "archived_at": None,
        }
        column = row.get("_price_column")
        price = to_float(item.extra.get("price"))
        previous = to_float(row.get(column)) if column else None
        if column and price and previous and abs(previous - price) > 0.5:
            patch[column] = price
            record_price(sb, row["_table"], row["id"], price, stamp, row.get("price_unit"))
        try:
            sb.patch(row["_table"], {"id": f"eq.{row['id']}"}, patch)
            done += 1
        except Exception as error:  # noqa: BLE001
            log(f"  ! refresh: {error}")
    return done


def uniquify_existing(sb: "Supabase", limit: int, dry_run: bool) -> int:
    """Разовый проход по уже сохраненным описаниям площадок: убираем дословные копии, ставим пометку rules."""
    done = 0
    seen: set[str] = set()
    for origin_filter in ("eq.source", "is.null"):
        while done < limit:
            try:
                rows = sb.get(
                    "apartments",
                    {
                        "select": "id,description,source_id",
                        "source": "in.(domovita,weekend)",
                        "description_origin": origin_filter,
                        "order": "id",
                        "limit": "100",
                    },
                )
            except Exception as error:  # noqa: BLE001 - проход необязательный, прогон не роняем
                log(f"  ! uniquify: {error}")
                return done
            fresh = [row for row in rows if str(row.get("id")) not in seen]
            if not fresh:
                break
            for row in fresh:
                text = str(row.get("description") or "")
                new = uniquify_text(text, str(row.get("source_id") or row.get("id")))
                seen.add(str(row.get("id")))
                if not new.strip():
                    # пустое описание оставляем шагу дозаполнения, пометку не ставим
                    continue
                payload: dict[str, Any] = {"description_origin": "rules"}
                if new != text:
                    payload["description"] = new
                if not dry_run:
                    sb.patch("apartments", {"id": f"eq.{row['id']}"}, payload)
                done += 1
                if done >= limit:
                    break
    return done


def pick_head(items: list[RawItem], limit: int) -> list[RawItem]:
    """Свежие сверху, но одному городу не больше 40 процентов слотов: иначе Минск забирает всю выдачу."""
    city_items = [entry for entry in items if entry.source not in TEXT_SOURCES]
    present = len({entry.city_hint or "" for entry in city_items}) or 1
    soft = max(1, min(int(limit * CITY_SOFT_SHARE), limit // present))
    hard = max(soft, int(limit * CITY_HARD_SHARE))
    counts: dict[str, int] = {}
    head: list[RawItem] = []
    spare: list[RawItem] = []
    text_taken = 0
    for entry in items:
        if len(head) >= limit:
            break
        if entry.source in TEXT_SOURCES:
            if text_taken < TEXT_HEAD_CAP:
                text_taken += 1
                head.append(entry)
            else:
                spare.append(entry)
            continue
        city = entry.city_hint or ""
        if counts.get(city, 0) < soft:
            counts[city] = counts.get(city, 0) + 1
            head.append(entry)
        else:
            spare.append(entry)
    for entry in spare:
        if len(head) >= limit:
            break
        if entry.source in TEXT_SOURCES:
            if text_taken >= TEXT_HEAD_CAP:
                continue
            text_taken += 1
            head.append(entry)
            continue
        city = entry.city_hint or ""
        if counts.get(city, 0) >= hard:
            continue
        counts[city] = counts.get(city, 0) + 1
        head.append(entry)
    return head


def looks_apartment(item: RawItem) -> bool:
    kind = item.extra.get("type")
    if kind:
        return kind == "apartment"
    low = (item.text or "").lower()
    return bool(
        re.search(r"сдам|сдаётся|сдается|сдают|аренд|посуточно|на сутки", low)
        and re.search(r"квартир|студи|комнат", low)
    )


def known_phones(sb: "Supabase", items: list[RawItem]) -> set[str]:
    """Телефоны, которые уже есть в квартирах за сутки: такие объявления модель не нужна."""
    phones = sorted(
        {
            phone
            for item in items
            if looks_apartment(item)
            for phone in [norm_phone(item.phone) or norm_phone(find_phone(item.text or ""))]
            if phone
        }
    )
    found: set[str] = set()
    since = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%S")
    for start in range(0, len(phones), 100):
        chunk = '","'.join(phones[start : start + 100])
        try:
            rows = sb.get(
                "apartments",
                {
                    "select": "contact_phone",
                    "contact_phone": f'in.("{chunk}")',
                    "created_at": f"gte.{since}",
                    "limit": "1000",
                },
            )
        except Exception as error:  # noqa: BLE001 - без проверки просто разберём моделью
            log(f"  ! phone check: {error}")
            return found
        found.update(str(row.get("contact_phone") or "") for row in rows)
    return found


def junk_verdict(item: RawItem) -> dict[str, Any] | None:
    """Явный мусор отсекаем правилами, не тратя модель.

    Отказ возвращаем только когда сомнений нет: риелторское объявление, встречный спрос,
    карточка без города. Всё спорное по-прежнему уходит в модель.
    """
    if item.extra.get("prebuilt"):
        return None
    low = (item.text or "").lower()
    if any(marker in low for marker in REALTOR_MARKERS):
        return {"keep": False, "reason": "realtor"}
    if any(marker in low for marker in DEMAND_MARKERS):
        return {"keep": False, "reason": "demand, not an offer"}
    if item.source not in TEXT_SOURCES:
        city = item.city_hint or city_from_text(item.text or "")
        resolved = resolve_city(city)
        if not resolved or resolved not in CITIES:
            return {"keep": False, "reason": "unknown city"}
    return None


def llm_classify(item: RawItem, settings: Settings, session: requests.Session) -> dict[str, Any] | None:
    if not settings.openrouter_api_key:
        return heuristic_classify(item)
    settings.usd_rate = settings.usd_rate or fetch_usd_rate(session)
    body = {
        "model": settings.openrouter_model,
        "temperature": 0.1,
        "max_tokens": 1600,
        "reasoning": {"effort": "none"},
        "include_reasoning": False,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "system",
                "content": SYSTEM_PROMPT.replace("__USD_RATE__", f"{settings.usd_rate:.2f}"),
            },
            {
                "role": "user",
                "content": "Дата сегодня: "
                + now_utc().strftime("%Y-%m-%d")
                + "\nОбъявление:\n"
                + json.dumps(item.as_prompt(), ensure_ascii=False),
            },
        ],
    }
    for attempt in range(2):
        try:
            response = session.post(
                OPENROUTER_URL,
                data=json.dumps(body),
                headers={
                    "Authorization": f"Bearer {settings.openrouter_api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://avizo.by/",
                    "X-Title": "Avizo BY parser",
                },
                timeout=90,
            )
        except requests.RequestException as error:
            log(f"  ! llm request failed: {error}")
            time.sleep(3)
            continue
        if response.status_code == 429:
            log("  ! llm rate limited, waiting 20s")
            time.sleep(20)
            continue
        if response.status_code >= 400:
            log(f"  ! llm {response.status_code}: {response.text[:200]}")
            if response.status_code in (401, 402, 403):
                return heuristic_classify(item)
            time.sleep(2)
            continue
        try:
            content = response.json()["choices"][0]["message"]["content"]
        except (KeyError, IndexError, ValueError):
            log("  ! llm: unexpected response")
            continue
        parsed = parse_json_object(content)
        if parsed is not None:
            return parsed
    return heuristic_classify(item)


def parse_json_object(content: str) -> dict[str, Any] | None:
    text = (content or "").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        data = json.loads(text[start : end + 1])
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def heuristic_classify(item: RawItem) -> dict[str, Any] | None:
    """Fallback when OpenRouter is not configured or is down."""
    text = item.text or ""
    low = text.lower()
    if item.source in ("telegram", "vk"):
        # без LLM текстовые посты разбирать небезопасно - пропускаем до настройки ключа
        return {"keep": False, "reason": "llm key required for text sources"}
    if any(marker in low for marker in REALTOR_MARKERS):
        return {"keep": False, "reason": "realtor"}
    daily = item.extra.get("price_unit") == "day" or any(marker in low for marker in DAILY_RENT_MARKERS)
    if any(marker in low for marker in DEMAND_MARKERS):
        return {"keep": False, "reason": "demand, not an offer"}
    phone = item.phone or find_phone(text)
    telegram = find_telegram(text)
    if not phone and not telegram:
        return {"keep": False, "reason": "no contacts"}
    city = item.city_hint or city_from_text(text)
    if not city:
        return {"keep": False, "reason": "unknown city"}
    forced = item.extra.get("type")
    rental = bool(
        re.search(r"сдам|сдаётся|сдается|сдают|аренд|посуточно|на сутки|за месяц|в месяц", low)
        and re.search(r"квартир|студи|комнат|жиль", low)
    )
    if forced == "apartment" or rental:
        kind = "apartment"
    elif re.search(r"ремонт|сантехник|электрик|плитк|мебел|окн|кондиционер|строит", low):
        kind = "repair"
    elif re.search(r"скидк|акци|-\d{1,2}\s?%", low):
        kind = "deal"
    else:
        kind = "service"
    first_line = next((line.strip() for line in text.splitlines() if len(line.strip()) > 12), "")
    if not (item.extra.get("rooms") or item.extra.get("address")):
        headline = re.sub(r"\+?375[\d\s\-()]{7,}", "", first_line)
        headline = re.sub(r"(https?://\S+|t\.me/\S+|@\w+)", "", headline)
        first_line = re.sub(r"[^\w\s.,:;!?()\-+/№%«»\"']", "", headline)
        first_line = re.sub(r"^\s*срочно[!,.\s]*", "", first_line, flags=re.I)
        first_line = shorten(re.sub(r"\s{2,}", " ", first_line).strip(" ,--") or headline)
        first_line = first_line[:1].upper() + first_line[1:]
    rooms_label = item.extra.get("rooms")
    address = str(item.extra.get("address") or "").strip()
    if forced == "apartment" or rental:
        if rooms_label or address:
            first_line = (
                (f"{rooms_label}-комнатная квартира" if rooms_label else "Квартира")
                + (" посуточно" if daily else "")
                + (f", {address}" if address else f", {city}")
            )
        else:
            first_line = clamp(shorten(first_line), 5, 120)
    price = to_float(item.extra.get("price")) or (
        to_float(PRICE_RE.search(text).group(1)) if PRICE_RE.search(text) else None
    )
    rooms = item.extra.get("rooms")
    if rooms is None and (match := ROOMS_RE.search(text)):
        rooms = int(match.group(1))
    area = item.extra.get("area")
    if area is None and (match := AREA_RE.search(text)):
        area = to_float(match.group(1))
    description = uniquify_text(text, item.source_id)
    if kind == "apartment" and not (item.extra.get("rooms") or item.extra.get("address")):
        stripped = re.sub(r"\+?375[\d\s\-()]{7,}", "", text)
        stripped = re.sub(r"(https?://\S+|@\w+|t\.me/\S+)", "", stripped)
        description = clamp(uniquify_text(stripped, item.source_id), 0, 3500)
    elif kind == "apartment":
        rooms_label = item.extra.get("rooms")
        address = str(item.extra.get("address") or "").strip()
        head = (
            f"Сдаётся {rooms_label}-комнатная квартира в {CITY_IN.get(city, city)}"
            if rooms_label
            else f"Сдаётся квартира в {CITY_IN.get(city, city)}"
        )
        if daily:
            head += " посуточно"
        if address:
            head += f", {address}"
        sentences = [head + "."]
        amenities = str(item.extra.get("amenities") or "").strip()
        if amenities:
            sentences.append(f"В квартире: {amenities}.")
        if price:
            period = "в сутки" if daily else "в месяц"
            sentences.append(f"Цена: {price:.0f} BYN {period}.")
        description = " ".join(sentences)
    return {
        "keep": True,
        "type": kind,
        "title": clamp(first_line or f"Объявление, {city}", 5, 120),
        "description": clamp(description, 0, 3500),
        "city": city,
        "rooms": rooms,
        "area": area,
        "floor": item.extra.get("floor"),
        "total_floors": item.extra.get("total_floors"),
        "price": price,
        "price_unit": ("day" if daily else "month") if kind == "apartment" else "job",
        "category": "remont" if kind == "repair" else ("services" if kind == "deal" else "other"),
        "contact_phone": phone,
        "contact_telegram": telegram,
        "contact_name": item.contact_name,
        "address": item.extra.get("address"),
    }


# ------------------------------------------------------------------------- Storage


def build_row(item: RawItem, parsed: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    kind = str(parsed.get("type") or "").lower()
    city = resolve_city(parsed.get("city")) or item.city_hint
    if not city:
        return None
    phone = norm_phone(parsed.get("contact_phone")) or item.phone or find_phone(item.text)
    telegram = (parsed.get("contact_telegram") or find_telegram(item.text) or "").lstrip("@") or None
    viber = norm_phone(parsed.get("contact_viber")) or None
    if not phone and not telegram and not viber and item.source not in CONTACTLESS_SOURCES:
        return None

    title = clamp(str(parsed.get("title") or ""), 5, 120)
    if len(title) < 5:
        return None
    description = clamp(clean_text(str(parsed.get("description") or "")), 0, 4000)
    if description and item.source in ("domovita", "weekend") and item.extra.get("description_origin") == "source":
        # Текст площадки-донора переставляем и вычищаем бренды: иначе десятки
        # объявлений одного агентства дают одинаковые описания на сайте.
        description = clamp(uniquify_text(strip_source_mentions(description), item.source_id), 0, 4000)
    photos = [url for url in item.photos if url.startswith("http") and not is_junk_photo(url)][:MAX_PHOTOS]

    common = {
        "city": city,
        "title": title,
        "description": description,
        "contact_name": (str(parsed.get("contact_name") or "").strip() or item.contact_name or None),
        "contact_phone": phone,
        "contact_telegram": telegram,
        "contact_viber": viber,
        "source": item.source,
        "source_id": item.source_id,
        "source_url": item.source_url,
        "description_origin": item.extra.get("description_origin")
        or ("llm" if item.extra.get("_parsed_by") == "llm" and parsed.get("description") else None),
        "is_active": True,
    }

    if kind == "apartment":
        property_type = str(item.extra.get("property_type") or parsed.get("property_type") or "").strip()
        if property_type not in ("apartment", "house"):
            property_type = "apartment"
        price = to_float(parsed.get("price"))
        if not price or price <= 0:
            return None
        rooms = to_int(parsed.get("rooms"))
        if rooms is not None:
            rooms = max(0, min(10, rooms))
        area = to_float(parsed.get("area"))
        unit = str(item.extra.get("price_unit") or parsed.get("price_unit") or "").strip()
        if unit not in ("day", "month", "total"):
            low_text = (item.text or "").lower()
            unit = "day" if any(marker in low_text for marker in DAILY_RENT_MARKERS) else "month"
        low, high = {"day": (10, 3000), "month": (100, 20000), "total": (5000, 3_000_000)}[unit]
        if property_type == "house" and unit == "total":
            # Дома дороже квартир: коттедж за МКАД легко переваливает за 3 млн.
            high = 15_000_000
        if not low <= price <= high:
            return None
        deal_type = str(item.extra.get("deal_type") or parsed.get("deal_type") or "").strip()
        if unit == "total":
            deal_type = "sale"
        if deal_type not in ("sale", "rent_daily", "rent_long"):
            deal_type = "rent_daily" if unit == "day" else "rent_long"
        if unit == "day" and deal_type == "rent_long":
            deal_type = "rent_daily"
        row = {
            **common,
            "price": price,
            "price_unit": unit,
            "deal_type": deal_type,
            "property_type": property_type,
            "rooms": rooms,
            "area": area if area and 5 <= area <= (1500 if property_type == "house" else 500) else None,
            "floor": to_int(parsed.get("floor")),
            "total_floors": to_int(parsed.get("total_floors")),
            "district": (str(parsed.get("district") or "").strip() or None),
            "address": (str(parsed.get("address") or "").strip() or None),
            "lat": to_float(parsed.get("lat")) or to_float(item.extra.get("lat")),
            "lng": to_float(parsed.get("lng")) or to_float(item.extra.get("lng")),
            "photos": photos or [COVERS["apartment"]],
            "is_owner": bool(phone),
        }
        return "apartments", row

    if kind in ("repair", "service"):
        section = "repair" if kind == "repair" else "other"
        allowed = REPAIR_CATEGORIES if section == "repair" else OTHER_CATEGORIES
        category = str(parsed.get("category") or "").strip()
        if category not in allowed:
            category = "other" if section == "other" else "remont"
        is_job = bool(item.extra.get("is_job"))
        if is_job:
            section = "other"
            allowed = OTHER_CATEGORIES
        unit = "month" if is_job else str(parsed.get("price_unit") or "").strip()
        if unit not in ("hour", "m2", "job", "visit", "day", "month"):
            unit = "job"
        price = to_float(parsed.get("price"))
        experience = to_int(parsed.get("experience_years"))
        row = {
            **common,
            "section": section,
            "category": category,
            "price_from": price if price and price > 0 else None,
            "price_unit": unit,
            "experience_years": max(0, min(70, experience)) if experience else None,
            "address": (str(parsed.get("address") or "").strip() or None),
            "photos": photos or [COVERS["repair" if section == "repair" else "service"]],
            "is_job": is_job,
        }
        return "services", row

    if kind == "deal":
        description = strip_source_mentions(description)
        common["description"] = description
        category = str(parsed.get("category") or "").strip()
        if category not in DEAL_CATEGORIES:
            category = "services"
        row = {
            **common,
            "category": category,
            "place_name": (str(parsed.get("place_name") or "").strip() or None),
            "address": (str(parsed.get("address") or "").strip() or None),
            "discount": (str(parsed.get("discount") or "").strip() or None),
            "photos": photos or [COVERS["deal"]],
        }
        return "local_deals", row

    return None


def titles_alike(left: str | None, right: str | None) -> bool:
    def tokens(value: str | None) -> set[str]:
        return {word for word in re.split(r"[^0-9a-zа-яё]+", (value or "").lower()) if len(word) > 2}

    first, second = tokens(left), tokens(right)
    if not first or not second:
        return False
    return len(first & second) / len(first | second) >= 0.6


def same_listing(table: str, row: dict[str, Any], candidate: dict[str, Any]) -> bool:
    """Один и тот же объект на разных площадках: совпали город и параметры."""
    if (candidate.get("city") or "") != (row.get("city") or ""):
        return False
    if table == "apartments":
        # Дом и квартира от одного агентства - разные объявления, склеивать нельзя.
        if (candidate.get("property_type") or "apartment") != (row.get("property_type") or "apartment"):
            return False
        rooms_left, rooms_right = row.get("rooms"), candidate.get("rooms")
        if rooms_left is not None and rooms_right is not None and rooms_left != rooms_right:
            return False
        price_left, price_right = to_float(row.get("price")), to_float(candidate.get("price"))
        if price_left and price_right and abs(price_left - price_right) / max(price_left, price_right) > 0.12:
            return False
        area_left, area_right = to_float(row.get("area")), to_float(candidate.get("area"))
        if area_left and area_right and abs(area_left - area_right) / max(area_left, area_right) > 0.15:
            return False
        return True
    return titles_alike(row.get("title"), candidate.get("title"))


def merge_into(sb: Supabase, table: str, candidate: dict[str, Any], item: RawItem, row: dict[str, Any], stamp: str) -> None:
    merged = [entry for entry in (candidate.get("merged_sources") or []) if isinstance(entry, dict)]
    known = {candidate.get("source")} | {entry.get("source") for entry in merged}
    if item.source not in known:
        merged.append(
            {
                "source": item.source,
                "url": item.source_url,
                "price": row.get("price") or row.get("price_from"),
            }
        )
    patch: dict[str, Any] = {
        "created_at": stamp,
        "updated_at": stamp,
        "is_active": True,
        "merged_sources": merged,
    }
    price = to_float(row.get("price"))
    current = to_float(candidate.get("price"))
    if table == "apartments" and price and current and price < current:
        patch["price"] = price
    sb.patch(table, {"id": f"eq.{candidate['id']}"}, patch)


PRICE_COLUMN = {"apartments": "price", "services": "price_from"}
PRICE_KIND = {"apartments": "apartment", "services": "service"}


_LATEST_PRICES: dict[tuple[str, str], float] = {}


def latest_prices(sb: Supabase) -> dict[tuple[str, str], float]:
    """Последняя цена по каждому объявлению: одна выборка на прогон вместо запроса на каждое."""
    if _LATEST_PRICES:
        return _LATEST_PRICES
    since = (now_utc() - timedelta(days=3)).isoformat()
    rows: list[dict[str, Any]] = []
    try:
        while True:
            batch = sb.get(
                "price_history",
                {
                    "select": "kind,item_id,price,price_unit",
                    "recorded_at": f"gte.{since}",
                    "order": "recorded_at.desc",
                    "limit": "1000",
                    "offset": str(len(rows)),
                },
            )
            rows.extend(batch)
            if len(batch) < 1000 or len(rows) >= 20000:
                break
    except Exception as error:  # noqa: BLE001
        log(f"  ! price_history read: {error}")
        return _LATEST_PRICES
    for row in rows:
        _LATEST_PRICES.setdefault(
            (row["kind"], row["item_id"]), (float(row["price"]), row.get("price_unit"))
        )
    return _LATEST_PRICES


def record_price(
    sb: Supabase, table: str, item_id: str, price: Any, stamp: str, unit: str | None = None
) -> None:
    column = PRICE_COLUMN.get(table)
    kind = PRICE_KIND.get(table)
    if not column or not kind or price is None:
        return
    try:
        value = float(price)
    except (TypeError, ValueError):
        return
    if value <= 0:
        return
    key = (kind, item_id)
    last = latest_prices(sb).get(key)
    if last and last[0] == value and last[1] == unit:
        return
    try:
        sb.insert(
            "price_history",
            {
                "kind": kind,
                "item_id": item_id,
                "price": value,
                "price_unit": unit,
                "recorded_at": stamp,
            },
        )
        _LATEST_PRICES[key] = (value, unit)
    except Exception as error:  # noqa: BLE001 - история цен не должна ронять парсер
        log(f"  ! price_history {item_id}: {error}")


PHONE_CANONICAL = re.compile(r"^\+375\d{9}$")
PRICE_UNITS = {
    "apartments": {"month", "day", "total"},
    "services": {"hour", "m2", "job", "visit", "day", "month"},
}
DEAL_TYPES = {"sale", "rent_daily", "rent_long"}


def validate_row(table: str, row: dict[str, Any]) -> list[str]:
    """Проверки перед записью в БД: лучше отбросить строку с логом, чем ловить check constraint."""
    problems: list[str] = []
    title = (row.get("title") or "").strip()
    if not 5 <= len(title) <= 120:
        problems.append(f"title {len(title)} символов")
    if row.get("city") not in CITIES:
        problems.append(f"город '{row.get('city')}' не из справочника")
    phone = row.get("contact_phone")
    if phone and not PHONE_CANONICAL.match(phone):
        problems.append(f"телефон '{phone}' не в формате +375XXXXXXXXX")
    for field in ("contact_telegram", "contact_email", "contact_instagram"):
        value = row.get(field)
        if value and len(value) > 120:
            problems.append(f"{field} слишком длинный")
    description = row.get("description") or ""
    if len(description) > 4000:
        problems.append("description длиннее 4000 символов")

    if table == "apartments":
        price = to_float(row.get("price"))
        if price is None or price <= 0:
            problems.append("price пустой или <= 0")
        if price is not None and price > 5_000_000:
            problems.append(f"price {price:.0f} больше 5 000 000")
        if row.get("price_unit") not in PRICE_UNITS["apartments"]:
            problems.append(f"price_unit '{row.get('price_unit')}'")
        if row.get("deal_type") not in DEAL_TYPES:
            problems.append(f"deal_type '{row.get('deal_type')}'")
        if row.get("property_type") not in ("apartment", "house"):
            problems.append(f"property_type '{row.get('property_type')}'")
        rooms = row.get("rooms")
        if rooms is not None and not 0 <= int(rooms) <= 10:
            problems.append(f"rooms {rooms}")
        area = row.get("area")
        if area is not None and not 5 <= float(area) <= 500:
            problems.append(f"area {area}")
        for field in ("floor", "total_floors"):
            value = row.get(field)
            if value is not None and not -5 <= int(value) <= 200:
                problems.append(f"{field} {value}")
    elif table == "services":
        if row.get("section") not in ("repair", "other"):
            problems.append(f"section '{row.get('section')}'")
        if row.get("price_unit") not in PRICE_UNITS["services"]:
            problems.append(f"price_unit '{row.get('price_unit')}'")
        price = to_float(row.get("price_from"))
        if price is not None and price < 0:
            problems.append("price_from < 0")

    photos = row.get("photos") or []
    if not isinstance(photos, list) or any(not str(url).startswith("http") for url in photos):
        problems.append("photos содержит не-URL")
    return problems


DUP_DAYS = 14
SPAM_PHONE_DAY = 20


def duplicate_reason(sb: "Supabase", table: str, row: dict[str, Any]) -> str:
    """Повтор того же объявления: тот же телефон или тот же заголовок в том же городе."""
    since = (datetime.now(timezone.utc) - timedelta(days=DUP_DAYS)).strftime("%Y-%m-%dT%H:%M:%S")
    checks: list[tuple[str, dict[str, Any]]] = []
    phone = row.get("contact_phone")
    if phone and not row.get("is_job"):
        try:
            same = sb.get(
                table,
                {
                    "select": "id",
                    "created_at": f"gte.{(datetime.now(timezone.utc) - timedelta(days=1)).strftime('%Y-%m-%dT%H:%M:%S')}",
                    "contact_phone": f"eq.{phone}",
                    "limit": str(SPAM_PHONE_DAY),
                },
            )
        except Exception:  # noqa: BLE001
            same = []
        if len(same) >= SPAM_PHONE_DAY:
            return "спам-номер"
        if same:
            return "телефон"
    title = (row.get("title") or "").strip()
    if title and row.get("city"):
        checks.append(("заголовок", {"title": f"eq.{title}", "city": f"eq.{row.get('city')}"}))
    for reason, filters in checks:
        try:
            rows = sb.get(table, {"select": "id", "created_at": f"gte.{since}", "limit": "1", **filters})
        except Exception:  # noqa: BLE001
            continue
        if rows:
            return reason
    return ""


PHONE_IN_TEXT = re.compile(r"(?:\+375|80\s?\(?(?:17|25|29|33|44))")


def has_phone(text: str | None) -> bool:
    return bool(PHONE_IN_TEXT.search(text or ""))


def save_item(
    sb: Supabase, item: RawItem, row: dict[str, Any], table: str, dry_run: bool
) -> tuple[str, dict[str, Any] | None]:
    problems = validate_row(table, row)
    if problems:
        log(f"  ! отклонено ({table}): {row.get('title', '')[:50]} - {'; '.join(problems)}")
        return "invalid", None
    if dry_run:
        return "dry-run", None

    price_column = PRICE_COLUMN.get(table)
    columns = "id" if not price_column else f"id,{price_column}"
    if table == "apartments":
        # при обновлении известного объявления дозаполняем пустые поля: у старых
        # записей адреса и координат не было, потому что их не было в выдаче
        columns += ",address,district,floor,total_floors,area,lat,lng,description"
    existing = sb.get(
        table,
        {
            "select": columns,
            "source": f"eq.{item.source}",
            "source_id": f"eq.{item.source_id}",
            "limit": "1",
        },
    )
    stamp = now_utc().isoformat()
    if existing:
        found = existing[0]
        patch: dict[str, Any] = {"created_at": stamp, "updated_at": stamp, "is_active": True, "archived_at": None}
        if price_column:
            previous = found.get(price_column)
            fresh = row.get(price_column)
            if previous is not None and fresh is not None:
                try:
                    changed = float(previous) != float(fresh)
                except (TypeError, ValueError):
                    changed = False
                if changed:
                    patch[price_column] = fresh
                    record_price(sb, table, found["id"], fresh, stamp, row.get("price_unit"))
        if table == "apartments":
            for field in ("address", "district", "floor", "total_floors", "area", "lat", "lng", "description"):
                if row.get(field) not in (None, "") and found.get(field) in (None, ""):
                    patch[field] = row[field]
            if "description" in patch:
                patch["description_origin"] = row.get("description_origin")
        sb.patch(table, {"id": f"eq.{found['id']}"}, patch)
        return "refreshed", None

    fingerprint = text_fingerprint(item.text) if item.source in TEXT_SOURCES else None
    if fingerprint:
        duplicates = sb.get(table, {"select": "id", "content_hash": f"eq.{fingerprint}", "limit": "1"})
        if duplicates:
            sb.patch(
                table,
                {"id": f"eq.{duplicates[0]['id']}"},
                {"created_at": stamp, "updated_at": stamp, "is_active": True, "archived_at": None},
            )
            return "refreshed", None

    if row.get("contact_phone"):
        columns = "id,city,title,source,source_id,source_url,merged_sources"
        if table == "apartments":
            columns += ",price,rooms,area,property_type"
        candidates = sb.get(
            table,
            {
                "select": columns,
                "contact_phone": f"eq.{row['contact_phone']}",
                "limit": "20",
            },
        )
        for candidate in candidates:
            if same_listing(table, row, candidate):
                merge_into(sb, table, candidate, item, row, stamp)
                return "merged", None

    if fingerprint:
        row = {**row, "content_hash": fingerprint}
    created = sb.insert(table, row)
    if created and price_column:
        record_price(sb, table, created["id"], created.get(price_column), stamp, created.get("price_unit"))
    return ("created", created) if created else ("failed", None)


GEOCODE_URL = "https://nominatim.openstreetmap.org/search"
GEOCODE_PER_RUN = 20
GEOCODE_MAX_KM = 25

CITY_CENTERS = {
    "Минск": (53.9023, 27.5619),
    "Гомель": (52.4412, 30.9878),
    "Гродно": (53.6667, 23.8167),
    "Брест": (52.0976, 23.7341),
    "Витебск": (55.1904, 30.2049),
    "Могилёв": (53.9007, 30.3319),
    "Бобруйск": (53.1384, 29.2214),
    "Барановичи": (53.1327, 26.0139),
    "Борисов": (54.2311, 28.5006),
    "Пинск": (52.1126, 26.0958),
    "Орша": (54.5081, 30.4178),
    "Мозырь": (52.0494, 29.2456),
}
BELARUS_CENTER = (53.7098, 27.9534)


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    dlat, dlng = radians(lat2 - lat1), radians(lng2 - lng1)
    h = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return 2 * 6371 * asin(sqrt(h))


def jitter_point(seed: str, center: tuple[float, float]) -> tuple[float, float]:
    """Детерминированное смещение внутри города - чтобы метки не слипались в одну точку."""
    import hashlib

    digest = hashlib.md5(seed.encode("utf-8")).digest()
    dlat = (digest[0] / 255 - 0.5) * 0.016
    dlng = (digest[1] / 255 - 0.5) * 0.024
    return round(center[0] + dlat, 6), round(center[1] + dlng, 6)


def geocode_pending(sb: Supabase, session: requests.Session, dry_run: bool) -> dict[str, int]:
    """Ставит точку на карте объявлениям, у которых есть адрес, но нет координат.

    Nominatim в Беларуси часто находит однофамильную улицу в другом городе, поэтому
    результат принимаем только если он в пределах 25 км от центра города, иначе
    ставим приблизительную точку в городе (geo_accuracy = 'city').
    Nominatim разрешает не больше одного запроса в секунду - соблюдаем.
    """
    result = {"street": 0, "city": 0, "missed": 0}
    try:
        rows = sb.get(
            "apartments",
            {
                "select": "id,city,address",
                "lat": "is.null",
                "is_active": "eq.true",
                "order": "created_at.desc",
                "limit": str(GEOCODE_PER_RUN),
            },
        )
    except Exception as error:  # noqa: BLE001
        log(f"geocode: {error}")
        return result

    for row in rows:
        city = row.get("city") or ""
        center = CITY_CENTERS.get(city, BELARUS_CENTER)
        address = (row.get("address") or "").strip()
        point: tuple[float, float] | None = None
        accuracy = "city"

        if address:
            try:
                response = session.get(
                    GEOCODE_URL,
                    params={
                        "q": f"{address}, {city}",
                        "format": "json",
                        "limit": "1",
                        "countrycodes": "by",
                    },
                    timeout=15,
                )
                data = response.json() if response.ok else []
            except (requests.RequestException, ValueError):
                data = []
            time.sleep(1.1)
            if data:
                try:
                    lat, lng = float(data[0]["lat"]), float(data[0]["lon"])
                except (KeyError, TypeError, ValueError):
                    lat, lng = 0.0, 0.0
                if lat and distance_km(lat, lng, center[0], center[1]) <= GEOCODE_MAX_KM:
                    point = (round(lat, 6), round(lng, 6))
                    accuracy = "street"

        if point is None:
            point = jitter_point(row["id"], center)
            result["city"] += 1
        else:
            result["street"] += 1

        if not dry_run:
            sb.patch("apartments", {"id": f"eq.{row['id']}"}, {"lat": point[0], "lng": point[1], "geo_accuracy": accuracy})
    return result


def verify_links(sb: Supabase, session: requests.Session, dry_run: bool) -> dict[str, int]:
    """Проверяет, что объявления на площадках ещё живы: снятые скрываем."""
    result: dict[str, int] = {"checked": 0, "dead": 0, "alive": 0, "unknown": 0}
    stamp = now_utc().isoformat()
    for table in ("apartments", "services", "local_deals"):
        try:
            rows = sb.get(
                table,
                {
                    "select": "id,source_url",
                    "source": "not.is.null",
                    "source_url": "not.is.null",
                    "is_active": "eq.true",
                    "order": "checked_at.asc.nullsfirst",
                    "limit": str(VERIFY_PER_TABLE),
                },
            )
        except Exception as error:  # noqa: BLE001
            log(f"verify {table}: {error}")
            continue
        started = time.monotonic()
        for row in rows:
            if time.monotonic() - started > VERIFY_BUDGET_SECONDS:
                log(f"verify {table}: бюджет времени исчерпан, остальное - следующий прогон")
                break
            try:
                response = session.get(row["source_url"], timeout=VERIFY_TIMEOUT)
            except requests.RequestException:
                result["checked"] += 1
                result["unknown"] += 1
                # Без отметки строка снова окажется первой в очереди и будет
                # занимать слот проверки каждый прогон.
                if not dry_run:
                    sb.patch(table, {"id": f"eq.{row['id']}"}, {"checked_at": stamp})
                continue
            result["checked"] += 1
            body = response.text.lower()[:20000]
            dead = response.status_code in (404, 410) or any(marker in body for marker in DEAD_MARKERS)
            if dead:
                result["dead"] += 1
                if not dry_run:
                    sb.patch(
                        table,
                        {"id": f"eq.{row['id']}"},
                        {"is_active": False, "archived_at": stamp, "checked_at": stamp},
                    )
                    drop_from_indexing(sb, [listing_url(table, row["id"])])
                log(f"  verify: снято с публикации (архив) - {row['source_url'][:70]}")
            else:
                result["alive"] += 1
                if not dry_run:
                    sb.patch(table, {"id": f"eq.{row['id']}"}, {"checked_at": stamp})
            time.sleep(0.3)
    log(f"verify: {result}")
    return result


def telegram_settings(sb: Supabase) -> tuple[str, str, bool]:
    try:
        rows = sb.get("integration_settings", {"select": "*", "id": "eq.main", "limit": "1"})
    except Exception as error:  # noqa: BLE001
        log(f"telegram: настройки недоступны ({error})")
        return "", "", False
    if not rows:
        return "", "", False
    row = rows[0]
    token = (row.get("telegram_post_token") or row.get("telegram_bot_token") or "").strip()
    channel = (row.get("telegram_channel") or "").strip()
    enabled = bool(row.get("telegram_posting")) and bool(token) and bool(channel)
    return token, channel, enabled


def price_label(row: dict[str, Any]) -> str:
    price = to_float(row.get("price"))
    if not price:
        return ""
    unit = {"day": " в сутки", "month": " в месяц"}.get(str(row.get("price_unit") or ""), "")
    return f"{price:.0f} BYN{unit}"


def telegram_caption(table: str, row: dict[str, Any]) -> str:
    icon = {"apartments": "🏠", "services": "🛠", "local_deals": "🎁"}.get(table, "📌")
    heading = {"apartments": "Квартира", "services": "Услуга", "local_deals": "Акция"}.get(table, "Объявление")
    lines = [f"{icon} <b>{html.escape(row.get('title') or '')}</b>", f"{heading} · {html.escape(row.get('city') or '')}"]
    if table == "apartments":
        details = []
        if row.get("rooms"):
            details.append(f"{int(row['rooms'])}-комн.")
        if to_float(row.get("area")):
            details.append(f"{to_float(row['area']):.0f} м²")
        label = price_label(row)
        if label:
            details.append(label)
        if details:
            lines.append(" · ".join(details))
    elif row.get("price_from"):
        lines.append(f"от {to_float(row['price_from']):.0f} BYN")
    return "\n".join(lines)[:1000]


def telegram_markup(link: str) -> dict[str, Any]:
    return {"inline_keyboard": [[{"text": "Смотреть на Avizo BY", "url": link}]]}


WATERMARK_SOURCES = {"posutki", "anika", "domovita"}
WATERMARK_HOSTS = ("posutki.by", "anika.by", "domovita.by")
WATERMARK_KEEP_HEIGHT = 85


def photo_for_post(url: str, source: str | None) -> str:
    """Ссылка на фото без нижней полосы, где сайт-источник ставит свой логотип."""
    if not url:
        return url
    host = (urlparse(url).hostname or "").removeprefix("www.")
    marked = (source or "") in WATERMARK_SOURCES or any(
        host == domain or host.endswith(f".{domain}") for domain in WATERMARK_HOSTS
    )
    if not marked:
        return url
    query = urlencode(
        {
            "url": url,
            "output": "jpg",
            "q": "85",
            "w": "1200",
            "cx": "0",
            "cy": "0",
            "cw": "100%",
            "ch": f"{WATERMARK_KEEP_HEIGHT}%",
        }
    )
    return f"https://wsrv.nl/?{query}"


def telegram_post(session: requests.Session, token: str, channel: str, table: str, row: dict[str, Any]) -> bool:
    kind = {"apartments": "apartment", "services": "service", "local_deals": "deal"}[table]
    link = f"{SITE_URL}/listing/{kind}/{row['id']}/"
    caption = telegram_caption(table, row)
    markup = telegram_markup(link)
    photos = row.get("photos") or []
    photo = photo_for_post(str(photos[0]), row.get("source")) if isinstance(photos, list) and photos else None
    api = f"https://api.telegram.org/bot{token}"
    base: dict[str, Any] = {"chat_id": channel, "parse_mode": "HTML"}
    attempts: list[tuple[str, dict[str, Any]]] = []
    if photo:
        attempts.append(("sendPhoto", {**base, "photo": photo, "caption": caption, "reply_markup": markup}))
    attempts.append(
        ("sendMessage", {**base, "text": caption, "reply_markup": markup, "disable_web_page_preview": True})
    )
    for method, payload in attempts:
        try:
            response = session.post(f"{api}/{method}", json=payload, timeout=20)
        except Exception as error:  # noqa: BLE001
            log(f"  telegram error: {error}")
            continue
        if response.status_code < 400:
            return True
        log(f"  telegram {method} failed {response.status_code}: {response.text[:140]}")
    # без кнопки пост важнее оформления
    fallback = f'{caption[:900]}\n\n<a href="{link}">Смотреть на Avizo BY</a>'
    if photo:
        method = "sendPhoto"
        payload = {**base, "photo": photo, "caption": fallback}
    else:
        method = "sendMessage"
        payload = {**base, "text": fallback, "disable_web_page_preview": True}
    try:
        response = session.post(f"{api}/{method}", json=payload, timeout=20)
    except Exception as error:  # noqa: BLE001
        log(f"  telegram error: {error}")
        return False
    if response.status_code >= 400:
        log(f"  telegram fallback failed {response.status_code}: {response.text[:160]}")
        return False
    return True


def vk_group_caption(table: str, row: dict[str, Any], link: str) -> str:
    heading = {"apartments": "Квартира", "services": "Услуга", "local_deals": "Акция"}.get(table, "Объявление")
    lines = [str(row.get("title") or heading), f"{heading} · {row.get('city') or ''}"]
    if table == "apartments":
        details = []
        if row.get("rooms"):
            details.append(f"{int(row['rooms'])}-комн.")
        if to_float(row.get("area")):
            details.append(f"{to_float(row['area']):.0f} м²")
        label = price_label(row)
        if label:
            details.append(label)
        if details:
            lines.append(" · ".join(details))
    elif row.get("price_from"):
        lines.append(f"от {to_float(row['price_from']):.0f} BYN")
    if link:
        lines.append(link)
    return "\n".join(lines)[:4000]


VK_PHOTO_MAX = 50 * 1024 * 1024


def vk_upload_photo(session: requests.Session, token: str, group_id: str, url: str) -> str | None:
    """Загружает фото объявления на стену сообщества. Нужен ключ пользователя: с ключом сообщества ВК не дает загружать фото."""
    response = http_get(session, url, timeout=30)
    if response is None:
        return None
    data = response.content
    if not data or len(data) > VK_PHOTO_MAX:
        return None
    server = vk_call(session, "photos.getWallUploadServer", token, group_id=group_id)
    upload_url = (server or {}).get("upload_url")
    if not upload_url:
        return None
    try:
        upload = session.post(upload_url, files={"photo": ("photo.jpg", data, "image/jpeg")}, timeout=60)
        payload = upload.json()
    except (requests.RequestException, ValueError) as error:
        log(f"  vk photo upload failed: {error}")
        return None
    saved = vk_call(
        session,
        "photos.saveWallPhoto",
        token,
        group_id=group_id,
        photo=payload.get("photo") or "",
        server=payload.get("server") or "",
        hash=payload.get("hash") or "",
    )
    if not saved:
        return None
    photo = saved[0]
    return f"photo{photo.get('owner_id')}_{photo.get('id')}"


def vk_posting_state(sb: Supabase) -> tuple[int, float]:
    """Сколько постов ушло за сутки и сколько минут прошло с последнего."""
    try:
        since = (now_utc() - timedelta(hours=24)).isoformat()
        rows = sb.get(
            "vk_post_log",
            {"select": "created_at", "created_at": f"gte.{since}", "order": "created_at.desc"},
        )
    except Exception as error:  # noqa: BLE001 - история постов не должна ронять прогон
        log(f"vk: история постов недоступна ({type(error).__name__})")
        return 0, 1e6
    if not rows:
        return 0, 1e6
    last = parse_dt(rows[0].get("created_at"))
    gap = (now_utc() - last).total_seconds() / 60 if last else 1e6
    return len(rows), gap


def vk_group_post(
    session: requests.Session,
    token: str,
    group_id: str,
    table: str,
    row: dict[str, Any],
    user_token: str = "",
) -> bool:
    kind = {"apartments": "apartment", "services": "service", "local_deals": "deal"}[table]
    link = f"{SITE_URL}/listing/{kind}/{row['id']}/"
    photos = row.get("photos") or []
    attachment = None
    if user_token and isinstance(photos, list) and photos:
        attachment = vk_upload_photo(
            session, user_token, group_id, photo_for_post(str(photos[0]), row.get("source"))
        )
        if attachment is None:
            log("  vk: фото не загрузилось, пост уйдет текстом со ссылкой")
    params: dict[str, Any] = {
        "owner_id": f"-{group_id}",
        "from_group": 1,
        "message": vk_group_caption(table, row, link),
    }
    if attachment:
        params["attachments"] = attachment
    response = vk_call(session, "wall.post", token, **params)
    return bool(response and response.get("post_id"))


def resolve_owner_id(sb: Supabase) -> str | None:
    rows = sb.get("profiles", {"select": "id", "email": f"eq.{PARSER_EMAIL}", "limit": "1"})
    if rows:
        return rows[0]["id"]
    rows = sb.get("profiles", {"select": "id", "is_admin": "eq.true", "limit": "1"})
    return rows[0]["id"] if rows else None


def cleanup(sb: Supabase, dry_run: bool) -> dict[str, int]:
    now = now_utc()
    plan = {
        "apartments": (APARTMENT_UNVIEWED_TTL_DAYS, APARTMENT_TTL_DAYS),
        "services": (SERVICE_UNVIEWED_TTL_DAYS, SERVICE_TTL_DAYS),
        "local_deals": (SERVICE_UNVIEWED_TTL_DAYS, SERVICE_TTL_DAYS),
    }
    removed: dict[str, int] = {}
    for table, (unviewed_days, viewed_days) in plan.items():
        stale_ids: set[str] = set()
        for views_filter, days in (("eq.0", unviewed_days), ("gt.0", viewed_days)):
            params = {
                "select": "id",
                "source": "not.is.null",
                "views": views_filter,
                "created_at": f"lt.{(now - timedelta(days=days)).isoformat()}",
            }
            try:
                stale_ids.update(row["id"] for row in sb.get(table, params))
            except Exception as error:  # noqa: BLE001
                log(f"cleanup {table}: {error}")
        if dry_run:
            removed[table] = len(stale_ids)
            continue
        count = 0
        for row_id in stale_ids:
            sb.patch(table, {"id": f"eq.{row_id}"}, {"is_active": False, "archived_at": now.isoformat()})
            drop_from_indexing(sb, [listing_url(table, row_id)])
            count += 1
        removed[table] = count

    expired_deals = 0
    try:
        stale_deals = sb.get(
            "local_deals",
            {
                "select": "id",
                "source": "not.is.null",
                "is_active": "eq.true",
                "valid_until": f"lt.{now.date().isoformat()}",
            },
        )
        for row in stale_deals:
            if not dry_run:
                sb.patch(
                    "local_deals",
                    {"id": f"eq.{row['id']}"},
                    {"is_active": False, "archived_at": now.isoformat()},
                )
                drop_from_indexing(sb, [listing_url("local_deals", row["id"])])
            expired_deals += 1
    except Exception as error:  # noqa: BLE001 - просроченная акция не должна ронять парсер
        log(f"cleanup local_deals expired: {error}")
    removed["deals_expired"] = expired_deals

    purged: dict[str, int] = {}
    for table in plan:
        try:
            old = sb.get(
                table,
                {
                    "select": "id",
                    "archived_at": f"lt.{(now - timedelta(days=ARCHIVE_TTL_DAYS)).isoformat()}",
                },
            )
        except Exception as error:  # noqa: BLE001
            log(f"cleanup {table}: {error}")
            continue
        purged[table] = sum(sb.delete(table, {"id": f"eq.{row['id']}"}) for row in old)

    retention = {
        "price_history": ("recorded_at", PRICE_HISTORY_TTL_DAYS),
        "analytics_events": ("created_at", ANALYTICS_TTL_DAYS),
        "indexing_queue": ("sent_at", INDEXING_QUEUE_TTL_DAYS),
    }
    trimmed: dict[str, int] = {}
    for table, (column, days) in retention.items():
        if dry_run:
            continue
        trimmed[table] = sb.delete(table, {column: f"lt.{(now - timedelta(days=days)).isoformat()}"})

    log(f"cleanup: archived={removed} purged={purged} retention={trimmed}")
    return removed


DEALS_STALE_HOURS = 4


def deals_are_stale(sb: Supabase) -> bool:
    rows = sb.get(
        "local_deals",
        {"select": "updated_at", "source": "eq.salepost", "order": "updated_at.desc", "limit": "1"},
    )
    if not rows:
        return True
    try:
        last = datetime.fromisoformat(str(rows[0].get("updated_at")).replace("Z", "+00:00"))
    except ValueError:
        return True
    return (datetime.now(timezone.utc) - last) >= timedelta(hours=DEALS_STALE_HOURS)


def main() -> int:
    # Страховка: сетевой вызов без явного таймаута не должен вешать весь прогон.
    socket.setdefaulttimeout(25)
    parser = argparse.ArgumentParser(description="Avizo BY autoparser")
    parser.add_argument("--limit", type=int, default=120, help="max items processed per run")
    parser.add_argument(
        "--uniquify-existing",
        type=int,
        default=200,
        help="сколько старых описаний Domovita и Weekend уникализировать за прогон",
    )
    parser.add_argument(
        "--llm-budget",
        type=int,
        default=int(os.environ.get("LLM_MAX_CALLS", "15")),
        help="сколько запросов к модели разрешить за прогон (дальше только правила)",
    )
    parser.add_argument("--per-city", type=int, default=6, help="max Onliner items per city")
    parser.add_argument("--per-city-small", type=int, default=3, help="max Onliner items per small town")
    parser.add_argument("--city", default="", help="only this city")
    parser.add_argument("--dry-run", action="store_true", help="collect and classify, do not write")
    parser.add_argument("--force", action="store_true", help="запустить даже если прошлый прогон был недавно")
    parser.add_argument("--no-cleanup", action="store_true", help="skip stale rows cleanup")
    parser.add_argument(
        "--no-skip-known",
        dest="skip_known",
        action="store_false",
        help="сохранять и уже известные объявления, не только новые",
    )
    parser.add_argument("--no-verify", action="store_true", help="skip source link verification")
    parser.add_argument("--no-geocode", action="store_true", help="skip map coordinates lookup")
    parser.add_argument("--no-telegram", action="store_true", help="skip telegram publishing")
    parser.add_argument("--no-vk", action="store_true", help="skip vk group publishing")
    parser.add_argument("--no-index", action="store_true", help="skip queueing new urls for IndexNow")
    parser.add_argument("--praca-limit", type=int, default=60, help="сколько вакансий praca.by брать за прогон")
    parser.add_argument("--no-deals", action="store_true", help="skip flyer refresh (salepost.by)")
    parser.add_argument("--describe", type=int, default=15, help="сколько описаний догенерировать за прогон")
    parser.add_argument("--domovita-pages", type=int, default=1, help="страниц на раздел Domovita")
    parser.add_argument("--domovita-per-section", type=int, default=6, help="объявлений с раздела Domovita за прогон")
    parser.add_argument("--domovita-limit", type=int, default=900, help="максимум объявлений Domovita за прогон")
    parser.add_argument("--onliner-country-pages", type=int, default=6, help="страниц общероссийской выдачи Onliner")
    parser.add_argument("--onliner-country-limit", type=int, default=60, help="объявлений Onliner по всей Беларуси")
    parser.add_argument("--realt-pages", type=int, default=5, help="страниц Realt за прогон")
    parser.add_argument("--realt-towns", type=int, default=8, help="городов Realt за прогон кроме Минска")
    parser.add_argument("--gohome-towns", type=int, default=12, help="городов GoHome за прогон")
    parser.add_argument("--gohome-per-city", type=int, default=3, help="объявлений GoHome с города")
    parser.add_argument("--weekend-towns", type=int, default=4, help="городов weekend.by за прогон кроме Минска")
    parser.add_argument("--sources", default="onliner,realt,gohome,telegram,vk,anika,domovita")
    parser.add_argument(
        "--extra-sources",
        default=os.environ.get("PARSER_EXTRA_SOURCES", "anika,vne,weekend,posutki,domovita,praca,doska,ibiz"),
        help="sources always added on top of --sources (comma separated, empty to disable)",
    )
    args = parser.parse_args()

    started = time.time()
    session = requests.Session()
    session.headers.update({"User-Agent": UA, "Accept-Language": "ru-RU,ru;q=0.9"})

    sb = Supabase(SUPABASE_URL, SUPABASE_KEY)
    settings = load_settings(sb)

    # Шесть прогонов в сутки: лишние запуски (расписание + ручные триггеры) выходим сразу.
    if not args.dry_run and not args.force:
        last_run = parse_dt(settings.parser_last_run_at)
        if last_run is not None:
            gap_hours = (now_utc() - last_run).total_seconds() / 3600
            if gap_hours < MIN_RUN_GAP_HOURS:
                log(
                    f"пропуск: прошлый прогон {gap_hours:.1f} ч назад, "
                    f"следующий не раньше {MIN_RUN_GAP_HOURS:g} ч"
                )
                return 0
        sb.patch("app_settings", {"id": "eq.1"}, {"parser_last_run_at": now_utc().isoformat()})

    selected = [name.strip() for name in args.sources.split(",") if name.strip()]
    for extra in (args.extra_sources or "").split(","):
        extra = extra.strip()
        if extra and extra not in selected:
            selected.append(extra)
    for disabled in [name for name in selected if name in DISABLED_SOURCES]:
        selected.remove(disabled)
        log(f"source {disabled} disabled: {DISABLED_SOURCES[disabled]}")
    cities = [CITIES[args.city]] if args.city in CITIES else list(CITIES.values())

    log(f"collect: {len(cities)} cities, sources={selected}")
    raw: list[RawItem] = []

    def add(source: str, fn) -> None:
        try:
            raw.extend(fn())
        except Exception as error:  # noqa: BLE001 - один источник не должен ронять прогон
            log(f"  ! source {source} failed: {type(error).__name__}: {error}")

    if "onliner" in selected:
        for city in cities:
            quota = args.per_city if city.name in ONLINER_CITIES else args.per_city_small
            add(
                f"onliner:{city.name}",
                lambda city=city, quota=quota: collect_onliner(session, city, quota),
            )
            time.sleep(0.25)  # городских запросов теперь много: держим темп, чтобы не ловить 429
        add("onliner:страна", lambda: collect_onliner_country(session, args.onliner_country_pages, args.onliner_country_limit))
    if "realt" in selected:
        add(
            "realt",
            lambda: collect_realt(session, args.realt_pages, towns=realt_targets(args.realt_towns)),
        )
    if "telegram" in selected:
        add("telegram", lambda: collect_telegram(session, settings.telegram_channels))
    if "vk" in selected:
        add("vk", lambda: collect_vk(session, settings.vk_service_token))
    if "gohome" in selected:
        add(
            "gohome",
            lambda: collect_gohome(
                session,
                slugs=town_window(args.gohome_towns),
                per_city=args.gohome_per_city,
            ),
        )
    if "praca" in selected:
        add("praca", lambda: collect_praca(session, args.praca_limit))
    if "doska" in selected:
        add("doska", lambda: collect_doska(session, 16))
    if "ibiz" in selected:
        add("ibiz", lambda: collect_ibiz(session, 16))
    if "anika" in selected:
        add("anika", lambda: collect_anika(session))
    if "vne" in selected:
        add("vne", lambda: collect_vne(session))
    if "weekend" in selected:
        add("weekend", lambda: collect_weekend(session, towns=args.weekend_towns))
    if "posutki" in selected:
        add("posutki", lambda: collect_posutki(session))
    if "domovita" in selected:
        warm: set[str] = set()
        if not args.city:
            try:
                offset = 0
                while offset < 20000:
                    rows = sb.get(
                        "apartments",
                        {
                            "select": "city",
                            "is_active": "eq.true",
                            "order": "city",
                            "limit": "1000",
                            "offset": str(offset),
                        },
                    )
                    warm.update(str(row.get("city") or "") for row in rows)
                    if len(rows) < 1000:
                        break
                    offset += 1000
            except Exception as error:  # noqa: BLE001 - без списка просто пойдём по кругу
                log(f"  ! не удалось получить города из базы: {error}")
        add(
            "domovita",
            lambda: collect_domovita(
                session,
                cities,
                pages=args.domovita_pages,
                per_section=args.domovita_per_section,
                budget=args.domovita_limit,
                warm_cities=warm,
            ),
        )

    before = len(raw)
    seen: set[str] = set()
    seen_text: set[str] = set()
    unique: list[RawItem] = []
    for entry in raw:
        if entry.source_id in seen or looks_like_noise(entry.text or ""):
            continue
        seen.add(entry.source_id)
        if entry.source in TEXT_SOURCES:
            fingerprint = text_fingerprint(entry.text)
            if fingerprint and fingerprint in seen_text:
                continue
            if fingerprint:
                seen_text.add(fingerprint)
        unique.append(entry)
    raw = unique
    log(f"prefilter: dropped {before - len(raw)} of {before} (dupes, realtors, demand ads)")

    bumped = 0
    if not args.dry_run and args.skip_known:
        raw, refresh_pairs, dropped = drop_known(sb, raw)
        log(f"known: {dropped} уже в базе, {len(refresh_pairs)} из них продлеваю без модели")
        bumped = refresh_known(sb, refresh_pairs, args.dry_run)

    # freshest first, then cap
    raw.sort(key=lambda entry: entry.posted_at or "", reverse=True)
    head = pick_head(raw, args.limit)
    head_ids = {entry.source_id for entry in head}
    # маленькие площадки дают мало объявлений и они старше свежих квартир - держим им место
    reserved: list[RawItem] = []
    for source in RESERVED_SOURCES:
        pool = [
            entry for entry in raw if entry.source == source and entry.source_id not in head_ids
        ]
        reserved.extend(pool[: RESERVED_SLOTS.get(source, RESERVED_PER_SOURCE)])
    raw = head + reserved
    log(f"collected {len(raw)} candidate items")

    owner_id = resolve_owner_id(sb) if not args.dry_run else None
    if not args.dry_run and not owner_id:
        log("fatal: parser profile not found (create parser@citypulse.by)")
        return 1

    llm_budget = max(0, args.llm_budget)
    llm_calls = 0
    rule_skips = 0
    seen_phones = known_phones(sb, raw) if not args.dry_run else set()
    if seen_phones:
        log(f"phones: {len(seen_phones)} номеров уже есть в свежих квартирах, их не разбираю")
    stats = {"created": 0, "refreshed": 0, "merged": 0, "failed": 0, "skipped": 0, "invalid": 0, "dry-run": 0}
    by_table: dict[str, int] = {}
    to_publish: list[tuple[str, dict[str, Any]]] = []
    created_urls: list[str] = []
    # посты из соцсетей без модели не разобрать: пускаем их первыми, остальное добьют правила
    raw.sort(key=lambda entry: 0 if entry.source in TEXT_SOURCES else 1)
    for index, item in enumerate(raw, start=1):
        prebuilt = item.extra.get("prebuilt")
        if not prebuilt and not item.phone and not has_phone(item.text):
            stats["skipped"] += 1
            continue
        if isinstance(prebuilt, dict):
            parsed = prebuilt
        elif (
            seen_phones
            and looks_apartment(item)
            and not item.extra.get("is_job")
            and (norm_phone(item.phone) or norm_phone(find_phone(item.text or ""))) in seen_phones
        ):
            stats["skipped"] += 1
            rule_skips += 1
            continue
        else:
            verdict = junk_verdict(item)
            if verdict is not None:
                parsed = verdict
                rule_skips += 1
            elif llm_calls < llm_budget:
                llm_calls += 1
                parsed = llm_classify(item, settings, session)
                item.extra["_parsed_by"] = "llm"
            else:
                if llm_calls == llm_budget:
                    log(f"llm: лимит {llm_budget} запросов исчерпан, дальше только правила")
                parsed = heuristic_classify(item)
        if (
            item.extra.get("is_job")
            and parsed
            and not parsed.get("keep")
            and "ваканс" in str(parsed.get("reason") or "").lower()
        ):
            parsed = {**parsed, "keep": True, "type": "service"}
        if not parsed or not parsed.get("keep"):
            stats["skipped"] += 1
            if parsed and parsed.get("reason"):
                log(f"[{index}/{len(raw)}] skip {item.source}: {parsed.get('reason')}")
            continue
        built = build_row(item, parsed)
        if built is None:
            stats["skipped"] += 1
            continue
        table, row = built
        row["contact_phone"] = norm_phone(row.get("contact_phone")) or row.get("contact_phone")
        if not row.get("contact_phone"):
            stats["skipped"] += 1
            log(f"[{index}/{len(raw)}] без телефона: {(row.get('title') or '')[:50]}")
            continue
        reason = duplicate_reason(sb, table, row)
        if reason:
            stats["skipped"] += 1
            log(f"[{index}/{len(raw)}] дубль по {reason}: {(row.get('title') or '')[:50]}")
            continue
        row["owner_id"] = owner_id if owner_id else "00000000-0000-4000-8000-000000000000"
        outcome, created = save_item(sb, item, row, table, args.dry_run)
        stats[outcome] = stats.get(outcome, 0) + 1
        if outcome in ("created", "refreshed", "merged"):
            by_table[table] = by_table.get(table, 0) + 1
        if outcome == "created" and created:
            created_urls.append(listing_url(table, created["id"]))
        if outcome == "created" and created and len(to_publish) < TELEGRAM_POST_LIMIT:
            to_publish.append((table, created))
        log(f"[{index}/{len(raw)}] {outcome:15s} {table:12s} {row['city']:12s} {row['title'][:60]}")
        time.sleep(0.2 if settings.openrouter_api_key else 0)

    if args.uniquify_existing:
        updated = uniquify_existing(sb, args.uniquify_existing, args.dry_run)
        if updated:
            log(f"uniquify: {updated} старых описаний площадок обновлено")

    if not args.no_verify:
        verify_links(sb, session, args.dry_run)

    if not args.no_geocode:
        try:
            geo = geocode_pending(sb, session, args.dry_run)
            log(f"geo: {geo['street']} по адресу, {geo['city']} по центру города")
        except Exception as error:  # noqa: BLE001 - карта не должна ронять парсер
            log(f"geo: пропущено ({type(error).__name__}: {error})")

    if not args.dry_run and args.describe > 0:
        try:
            import describer

            result = describer.backfill(sb, settings, session, limit=args.describe)
            log(f"describe: {result}")
        except Exception as error:  # noqa: BLE001 - описания не должны ронять парсер
            log(f"describe: пропущено ({type(error).__name__}: {error})")

    if to_publish and not args.no_telegram and not args.dry_run:
        token, channel, enabled = telegram_settings(sb)
        if not enabled:
            log("telegram: автопостинг выключен - включите его в админке (Интеграции)")
        else:
            posted = 0
            for table, created in to_publish:
                if telegram_post(session, token, channel, table, created):
                    posted += 1
                time.sleep(1.5)
            log(f"telegram: опубликовано {posted} из {len(to_publish)}")

    if to_publish and not args.no_vk and not args.dry_run:
        vk_group = str(settings.vk_group_id or "").lstrip("-").strip()
        if not (settings.vk_group_posting and settings.vk_group_token and vk_group):
            log("vk: публикация в группу выключена - включите её в админке")
        else:
            used, gap = vk_posting_state(sb)
            allowed = min(VK_POST_LIMIT, VK_DAILY_LIMIT - used)
            if allowed <= 0:
                log(f"vk: дневной лимит {VK_DAILY_LIMIT} постов исчерпан, остальное завтра")
            elif gap < VK_MIN_GAP_MINUTES:
                log(f"vk: прошлый пост {int(gap)} мин назад, ждём {VK_MIN_GAP_MINUTES} мин между постами")
            else:
                batch = to_publish[:allowed]
                posted = 0
                for index, (table, created) in enumerate(batch):
                    if index:
                        pause = random.randint(*VK_POST_PAUSE)
                        log(f"vk: пауза {pause} с перед следующим постом")
                        time.sleep(pause)
                    if vk_group_post(
                        session,
                        settings.vk_group_token,
                        vk_group,
                        table,
                        created,
                        settings.vk_user_token,
                    ):
                        posted += 1
                        sb.insert("vk_post_log", {"item_kind": table, "item_id": created["id"]})
                log(f"vk: опубликовано {posted} из {len(batch)}")

    if not args.dry_run:
        try:
            import notifier

            notifier.run(sb, settings, session)
        except Exception as error:  # noqa: BLE001 - бот и модерация не должны ронять парсер
            log(f"notifier: пропущено ({type(error).__name__}: {error})")

    if not args.dry_run and not args.no_index:
        # сначала отправляем то, что уже собрано деплоем, потом ставим в очередь свежие адреса
        try:
            import indexnow

            indexnow.main(["--limit", "180"])
        except Exception as error:  # noqa: BLE001 - индексация не должна ронять парсер
            log(f"indexnow: отправка пропущена ({type(error).__name__}: {error})")
        if created_urls:
            queued = enqueue_indexing(sb, created_urls)
            log(f"indexnow: {queued} новых адресов в очереди на индексацию")

    if not args.no_cleanup:
        cleanup(sb, args.dry_run)

    if not args.no_deals and not args.dry_run and deals_are_stale(sb):
        try:
            import deals_parser

            log("deals: обновляю листовки сетей")
            deals_parser.main(["--limit", "40"])
        except Exception as error:  # листовки не должны ломать основной парсер
            log(f"deals: пропущено ({error})")

    elapsed = time.time() - started
    log(
        f"llm: {llm_calls} запросов к модели, {rule_skips} отсеяно правилами, "
        f"{bumped} продлено без модели"
    )
    log(f"done in {elapsed:.1f}s: {stats} tables={by_table}")
    return 0


def run_guarded() -> int:
    """Тот же main(), но падение не проходит молча.

    В workflow шаг запускается через `|| echo`, поэтому упавший прогон выглядит
    зелёным. Отдельный шаг с алертом туда не добавить: у токена нет scope
    workflow. Поэтому о поломке сообщает сам парсер.
    """
    try:
        return main()
    except SystemExit:
        raise
    except BaseException as error:  # noqa: BLE001
        log(f"run failed: {error!r}")
        if os.environ.get("DRY_RUN", "false").lower() != "true":
            from alert import notify

            notify(f"Парсер Avizo BY упал, новые объявления не добавляются: {error!r}"[:600])
        raise


if __name__ == "__main__":
    register_domovita_towns()
    sys.exit(run_guarded())
