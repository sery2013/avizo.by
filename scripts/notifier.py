"""Telegram-бот для подборок и ИИ-проверка объявлений.

Запускается из scripts/autoparser.py в каждом прогоне (раз в 30 минут):
1) читает новые сообщения бота и привязывает чат по коду из профиля;
2) присылает в чат новые объявления по подборкам с включённым Telegram;
3) проверяет свежие объявления моделью и складывает вердикт в ai_status.
"""

from __future__ import annotations

import html
import json
import re
import time
from datetime import datetime, timezone
from typing import Any

import requests

SITE_URL = "https://avizo.by"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
TELEGRAM_API = "https://api.telegram.org/bot{token}/{method}"

KIND_LABEL = {"apartment": "Квартира", "service": "Услуга", "deal": "Акция"}
TABLE_LABEL = {"apartments": "Квартира", "services": "Услуга", "local_deals": "Акция"}

MODERATION_PROMPT = (
    "Ты модератор доски объявлений в Беларуси. Оцени объявление и верни строго JSON:\n"
    '{"verdict": "ok|suspect|spam|offtopic", "reason": "до 80 символов по-русски"}\n'
    "ok - нормальное объявление по теме раздела;\n"
    "suspect - похоже на мошенничество, просит предоплату, нереальная цена, подозрительный текст;\n"
    "spam - реклама сторонних сайтов, казино, крипта, заработок;\n"
    "offtopic - товар или услуга не того раздела (например, iPhone в квартирах)."
)


def log(message: str) -> None:
    print(message, flush=True)


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat()


def money(value: Any) -> str:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return ""
    return f"{number:.0f} BYN"


def plural(count: int, one: str, few: str, many: str) -> str:
    mod10, mod100 = count % 10, count % 100
    if mod10 == 1 and mod100 != 11:
        return one
    if 2 <= mod10 <= 4 and not 12 <= mod100 <= 14:
        return few
    return many


def parse_json_object(content: str) -> dict[str, Any] | None:
    text = (content or "").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        data = json.loads(text[start : end + 1])
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def telegram_call(session: requests.Session, token: str, method: str, **payload: Any) -> dict[str, Any]:
    try:
        response = session.post(
            TELEGRAM_API.format(token=token, method=method),
            data=json.dumps(payload),
            headers={"Content-Type": "application/json"},
            timeout=30,
        )
    except requests.RequestException as error:
        log(f"telegram: {method} failed ({error})")
        return {}
    if response.status_code >= 400:
        log(f"telegram: {method} {response.status_code}: {response.text[:160]}")
        return {}
    try:
        return response.json()
    except ValueError:
        return {}


def send_message(session: requests.Session, token: str, chat_id: int, text: str) -> bool:
    result = telegram_call(
        session,
        token,
        "sendMessage",
        chat_id=chat_id,
        text=text[:4000],
        parse_mode="HTML",
        disable_web_page_preview=True,
    )
    return bool(result.get("ok"))


def link_chats(sb: Any, token: str, session: requests.Session) -> int:
    state = sb.get("telegram_bot_state", {"select": "*", "id": "eq.main", "limit": "1"})
    offset = int(state[0].get("last_update_id") or 0) if state else 0

    try:
        response = session.get(
            TELEGRAM_API.format(token=token, method="getUpdates"),
            params={"offset": offset + 1, "timeout": 0, "allowed_updates": json.dumps(["message"])},
            timeout=30,
        )
        payload = response.json()
    except (requests.RequestException, ValueError) as error:
        log(f"telegram: getUpdates failed ({error})")
        return 0

    if not payload.get("ok"):
        # 409 - включён webhook (supabase/functions/telegram-bot), привязка идёт там
        if payload.get("error_code") != 409:
            log(f"telegram: getUpdates {payload.get('description', '')}")
        return 0

    linked = 0
    for update in payload.get("result", []):
        offset = max(offset, int(update.get("update_id") or 0))
        message = update.get("message") or {}
        chat = message.get("chat") or {}
        chat_id = chat.get("id")
        text = (message.get("text") or "").strip()
        if not chat_id:
            continue

        if not text.startswith("/start"):
            send_message(
                session,
                token,
                chat_id,
                "Это бот Avizo BY. Подключите уведомления в профиле: "
                f"{SITE_URL}/profile/searches",
            )
            continue

        parts = text.split(maxsplit=1)
        code = parts[1].strip() if len(parts) > 1 else ""
        if not code:
            send_message(
                session,
                token,
                chat_id,
                "Привет! Чтобы получать новые объявления по подборкам, откройте "
                f"{SITE_URL}/profile/searches и нажмите «Привязать Telegram».",
            )
            continue

        rows = sb.get(
            "telegram_link_tokens",
            {"select": "*", "token": f"eq.{code}", "used_at": "is.null", "limit": "1"},
        )
        if not rows:
            send_message(session, token, chat_id, "Ссылка устарела. Получите новую в профиле на Avizo BY.")
            continue

        row = rows[0]
        sb.patch(
            "profiles",
            {"id": f"eq.{row['user_id']}"},
            {
                "telegram_chat_id": chat_id,
                "telegram_username": chat.get("username"),
                "telegram_linked_at": now_utc(),
            },
        )
        sb.patch("telegram_link_tokens", {"token": f"eq.{code}"}, {"used_at": now_utc()})
        send_message(
            session,
            token,
            chat_id,
            "Готово! Теперь присылаем новые объявления по вашим подборкам. "
            f"Управлять подборками: {SITE_URL}/profile/searches",
        )
        linked += 1

    sb.patch("telegram_bot_state", {"id": "eq.main"}, {"last_update_id": offset, "updated_at": now_utc()})
    return linked


def search_matches(sb: Any, search_id: str) -> list[dict[str, Any]]:
    try:
        response = sb.session.post(
            f"{sb.url}/rest/v1/rpc/saved_search_matches",
            data=json.dumps({"p_search": search_id}),
            timeout=30,
        )
        if response.status_code >= 400:
            log(f"matches: {response.status_code} {response.text[:160]}")
            return []
        return response.json() or []
    except (requests.RequestException, ValueError) as error:
        log(f"matches: failed ({error})")
        return []


def notify_saved_searches(sb: Any, token: str, session: requests.Session, limit: int = 60) -> int:
    try:
        searches = sb.get(
            "saved_searches",
            {
                "select": "id,user_id,title,kind,city",
                "notify_telegram": "eq.true",
                "order": "created_at.asc",
                "limit": str(limit),
            },
        )
        profiles = sb.get(
            "profiles",
            {"select": "id,telegram_chat_id", "telegram_chat_id": "not.is.null", "limit": "500"},
        )
    except RuntimeError as error:
        log(f"notify: настройки недоступны ({error})")
        return 0

    chats = {row["id"]: row.get("telegram_chat_id") for row in profiles}
    sent = 0

    for search in searches:
        chat_id = chats.get(search["user_id"])
        if not chat_id:
            continue

        matches = search_matches(sb, search["id"])
        if not matches:
            continue

        title = search.get("title") or KIND_LABEL.get(search.get("kind", ""), "Подборка")
        lines = [f"🔔 <b>{html.escape(title)}</b>"]
        lines.append(
            f"{len(matches)} {plural(len(matches), 'новое объявление', 'новых объявления', 'новых объявлений')}"
        )
        for item in matches[:5]:
            label = TABLE_LABEL.get(
                {"apartment": "apartments", "service": "services", "deal": "local_deals"}[item["item_kind"]],
                "Объявление",
            )
            price = money(item.get("price"))
            tail = f" - {price}" if price else ""
            lines.append(f"\n• {html.escape(item.get('title') or '')} ({label}, {html.escape(item.get('city') or '')}){tail}")
        if len(matches) > 5:
            lines.append(f"\n…и ещё {len(matches) - 5}")

        link = f"{SITE_URL}/profile/searches"
        lines.append(f'\n<a href="{link}">Открыть подборки</a>')

        if send_message(session, token, chat_id, "\n".join(lines)):
            sent += 1
            sb.patch("saved_searches", {"id": f"eq.{search['id']}"}, {"last_seen_at": now_utc()})
        time.sleep(1.2)

    return sent


def moderate_recent(sb: Any, settings: Any, session: requests.Session, limit: int = 12) -> dict[str, int]:
    if not settings.openrouter_api_key:
        return {}

    stats: dict[str, int] = {}
    for table, columns in (
        ("apartments", "id,title,description,city,price"),
        ("services", "id,title,description,city,price_from"),
        ("local_deals", "id,title,description,city,discount"),
    ):
        try:
            rows = sb.get(
                table,
                {
                    "select": columns,
                    "ai_status": "is.null",
                    "is_active": "eq.true",
                    "order": "created_at.desc",
                    "limit": str(limit),
                },
            )
        except RuntimeError as error:
            log(f"moderation: {table} недоступен ({error})")
            continue

        for row in rows:
            body = {
                "model": settings.openrouter_model,
                "temperature": 0,
                "max_tokens": 200,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": MODERATION_PROMPT},
                    {
                        "role": "user",
                        "content": json.dumps(
                            {
                                "section": TABLE_LABEL.get(table, table),
                                "city": row.get("city"),
                                "title": row.get("title"),
                                "text": (row.get("description") or "")[:1200],
                            },
                            ensure_ascii=False,
                        ),
                    },
                ],
            }
            try:
                response = session.post(
                    OPENROUTER_URL,
                    data=json.dumps(body),
                    headers={
                        "Authorization": f"Bearer {settings.openrouter_api_key}",
                        "Content-Type": "application/json",
                        "HTTP-Referer": f"{SITE_URL}/",
                        "X-Title": "Avizo BY moderation",
                    },
                    timeout=60,
                )
                content = response.json()["choices"][0]["message"]["content"]
            except (requests.RequestException, KeyError, IndexError, ValueError) as error:
                log(f"moderation: запрос не удался ({error})")
                continue

            parsed = parse_json_object(content) or {}
            verdict = str(parsed.get("verdict") or "").lower()
            if verdict not in ("ok", "suspect", "spam", "offtopic"):
                continue
            sb.patch(
                table,
                {"id": f"eq.{row['id']}"},
                {
                    "ai_status": verdict,
                    "ai_reason": str(parsed.get("reason") or "")[:200],
                    "ai_checked_at": now_utc(),
                },
            )
            stats[verdict] = stats.get(verdict, 0) + 1
            time.sleep(0.4)

    return stats


def run(sb: Any, settings: Any, session: requests.Session) -> None:
    token, _channel, _enabled = _telegram_token(sb)
    if token:
        try:
            linked = link_chats(sb, token, session)
            if linked:
                log(f"telegram: привязано чатов - {linked}")
            sent = notify_saved_searches(sb, token, session)
            if sent:
                log(f"telegram: отправлено подборок - {sent}")
        except Exception as error:  # noqa: BLE001 - уведомления не должны ронять парсер
            log(f"telegram: пропущено ({type(error).__name__}: {error})")

    try:
        stats = moderate_recent(sb, settings, session)
        if stats:
            log(f"moderation: {stats}")
    except Exception as error:  # noqa: BLE001
        log(f"moderation: пропущено ({type(error).__name__}: {error})")


def _telegram_token(sb: Any) -> tuple[str, str, bool]:
    try:
        rows = sb.get("integration_settings", {"select": "*", "id": "eq.main", "limit": "1"})
    except RuntimeError:
        return "", "", False
    if not rows:
        return "", "", False
    row = rows[0]
    return (row.get("telegram_bot_token") or "").strip(), (row.get("telegram_channel") or "").strip(), bool(
        row.get("telegram_posting")
    )
