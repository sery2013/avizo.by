"""Отправка новых объявлений в Яндекс и Bing через IndexNow.

Запускается после деплоя сайта: только тогда новые страницы отдают 200.
Адреса берутся из очереди `indexing_queue`, которую наполняет autoparser.
Скрипт никогда не падает с ошибкой - индексация не должна ломать деплой.
"""

import argparse
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib import error, parse, request

ROOT = Path(__file__).resolve().parent.parent
SITE_URL = os.environ.get("SITE_URL", "https://avizo.by").rstrip("/")
HOST = parse.urlsplit(SITE_URL).netloc
ENDPOINTS = ("https://api.indexnow.org/indexnow", "https://yandex.com/indexnow")
MAX_URLS = 180
MARK_CHUNK = 50
DEAD_AFTER_DAYS = 3
KEY_RE = re.compile(r"^[0-9a-f]{32}$")


def log(message: str) -> None:
    print(f"indexnow: {message}", flush=True)


def find_key() -> str:
    key = (os.environ.get("INDEXNOW_KEY") or "").strip()
    if KEY_RE.match(key):
        return key
    for path in sorted((ROOT / "public").glob("*.txt")):
        if KEY_RE.match(path.stem):
            content = path.read_text(encoding="utf-8").strip()
            if content == path.stem:
                return path.stem
            log(f"файл {path.name} не совпадает по содержимому, пропускаю")
    return ""


def supabase_config() -> tuple[str, str]:
    url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    return url, key


def rest(url: str, key: str, method: str, path: str, payload: object | None = None) -> tuple[int, str]:
    data = json.dumps(payload).encode() if payload is not None else None
    req = request.Request(
        f"{url}/rest/v1/{path}",
        data=data,
        method=method,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
    )
    try:
        with request.urlopen(req, timeout=30) as response:
            return response.status, response.read().decode()
    except error.HTTPError as issue:
        return issue.code, issue.read().decode()[:300]
    except Exception as issue:  # noqa: BLE001
        return 0, f"{type(issue).__name__}: {issue}"


def pending_urls(limit: int) -> list[tuple[str, str]]:
    url, key = supabase_config()
    if not url or not key:
        log("нет SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY - очередь не читаю")
        return []
    status, body = rest(
        url,
        key,
        "GET",
        f"indexing_queue?select=url,created_at&sent_at=is.null&order=created_at.desc&limit={limit}",
    )
    if status != 200:
        log(f"очередь недоступна ({status}): {body[:200]}")
        return []
    return [(row["url"], row["created_at"]) for row in json.loads(body or "[]")]


def is_live(url: str) -> bool:
    req = request.Request(url, method="HEAD", headers={"User-Agent": "avizo-indexnow/1.0"})
    try:
        with request.urlopen(req, timeout=15) as response:
            return response.status == 200
    except Exception:  # noqa: BLE001
        return False


def filter_live(urls: list[str]) -> list[bool]:
    with ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(is_live, urls))


def is_stale(created_at: str, days: int = DEAD_AFTER_DAYS) -> bool:
    try:
        stamp = time.strptime(created_at[:19], "%Y-%m-%dT%H:%M:%S")
    except (TypeError, ValueError):
        return False
    return time.time() - time.mktime(stamp) > days * 86400


def submit(key: str, urls: list[str]) -> tuple[int, str]:
    body = json.dumps(
        {
            "host": HOST,
            "key": key,
            "keyLocation": f"{SITE_URL}/{key}.txt",
            "urlList": urls,
        }
    ).encode()
    last = (0, "no endpoint tried")
    for endpoint in ENDPOINTS:
        req = request.Request(
            endpoint,
            data=body,
            method="POST",
            headers={"Content-Type": "application/json; charset=utf-8"},
        )
        try:
            with request.urlopen(req, timeout=30) as response:
                return response.status, response.read().decode()[:200]
        except error.HTTPError as issue:
            last = (issue.code, issue.read().decode()[:200])
            log(f"{endpoint} ответил {issue.code}: {last[1]}")
        except Exception as issue:  # noqa: BLE001
            last = (0, f"{type(issue).__name__}: {issue}")
            log(f"{endpoint} недоступен: {last[1]}")
    return last


def mark_sent(urls: list[str], status: int, provider: str) -> None:
    url, key = supabase_config()
    if not url or not key:
        return
    stamp = time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime())
    for start in range(0, len(urls), MARK_CHUNK):
        chunk = urls[start : start + MARK_CHUNK]
        values = ",".join(f'"{item}"' for item in chunk)
        query = parse.quote(f"in.({values})", safe="")
        code, body = rest(
            url,
            key,
            "PATCH",
            f"indexing_queue?url={query}",
            {"sent_at": stamp, "status": status, "provider": provider},
        )
        if code >= 400 or code == 0:
            log(f"не удалось отметить отправку ({code}): {body[:160]}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="IndexNow: Яндекс и Bing")
    parser.add_argument("--limit", type=int, default=MAX_URLS, help="сколько адресов взять за прогон")
    parser.add_argument("--dry-run", action="store_true", help="только показать, ничего не отправлять")
    args = parser.parse_args(argv)

    key = find_key()
    if not key:
        log("ключ IndexNow не найден - пропускаю")
        return 0
    pending = pending_urls(args.limit)
    if not pending:
        log("новых адресов нет")
        return 0
    urls = [url for url, _ in pending]
    alive = filter_live(urls)
    live = [url for url, ok in zip(urls, alive) if ok]
    dead = [url for (url, created), ok in zip(pending, alive) if not ok and is_stale(created)]
    if dead:
        log(f"снимаю с очереди {len(dead)} адресов: страницы так и не появились")
        if not args.dry_run:
            mark_sent(dead, 0, "dead")
    dropped = len(urls) - len(live)
    if dropped:
        log(f"пропускаю {dropped} адресов, которые ещё не отдают 200")
    if not live:
        log("живых адресов нет - отправлять нечего")
        return 0
    log(f"к отправке {len(live)} адресов, ключ {key}")
    if args.dry_run:
        for item in live[:10]:
            log(f"  {item}")
        return 0
    status, body = submit(key, live)
    log(f"ответ IndexNow: {status} {body}".strip())
    if 200 <= status < 300:
        mark_sent(live, status, "indexnow")
    else:
        log("адреса остаются в очереди до следующего прогона")
    return 0


if __name__ == "__main__":
    sys.exit(main())
