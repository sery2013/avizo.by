"""Сообщение админу в Telegram, когда прогон парсера упал.

Раньше ошибка проглатывалась через `|| echo`, прогон оставался зелёным,
и о поломке можно было узнать только по пустой ленте. Скрипт берёт токен бота
из integration_settings, а получателей - из профилей админов.

Запуск: python scripts/alert.py "текст"
Нужны переменные SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

TELEGRAM_API = "https://api.telegram.org/bot{token}/{method}"


def log(message: str) -> None:
    print(message, flush=True)


def rest_get(path: str, params: dict[str, str]) -> list[dict]:
    base = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not base or not key:
        raise RuntimeError("нет SUPABASE_URL или SUPABASE_SERVICE_ROLE_KEY")
    url = f"{base}/rest/v1/{path}?{urllib.parse.urlencode(params)}"
    request = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode())


def bot_token() -> str:
    rows = rest_get("integration_settings", {"select": "telegram_bot_token", "id": "eq.main", "limit": "1"})
    return (rows[0].get("telegram_bot_token") or "").strip() if rows else ""


def admin_chats() -> list[str]:
    rows = rest_get(
        "profiles",
        {"select": "telegram_chat_id", "is_admin": "eq.true", "telegram_chat_id": "not.is.null", "limit": "20"},
    )
    return [str(row["telegram_chat_id"]) for row in rows if row.get("telegram_chat_id")]


def send(token: str, chat_id: str, text: str) -> bool:
    body = json.dumps(
        {"chat_id": chat_id, "text": text[:4000], "disable_web_page_preview": True}
    ).encode()
    request = urllib.request.Request(
        TELEGRAM_API.format(token=token, method="sendMessage"),
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return bool(json.loads(response.read().decode()).get("ok"))
    except (urllib.error.URLError, ValueError) as error:
        log(f"telegram error: {error}")
        return False


def notify(text: str) -> int:
    """Отправляет текст админам в Telegram. Возвращает число доставок."""
    run_url = os.environ.get("ALERT_RUN_URL", "").strip()
    if run_url:
        text = f"{text}\n{run_url}"
    try:
        token = bot_token()
    except Exception as error:  # noqa: BLE001
        log(f"alert: не смог прочитать настройки ({error})")
        return 0
    if not token:
        log("alert: в integration_settings нет токена бота")
        return 0

    chats = admin_chats()
    if not chats:
        log("alert: ни у одного админа нет привязанного Telegram")
        return 0

    sent = 0
    for chat_id in chats:
        if send(token, chat_id, text):
            sent += 1
    log(f"alert: отправлено {sent} из {len(chats)}")
    return sent


def main() -> int:
    text = sys.argv[1] if len(sys.argv) > 1 else "Прогон парсера завершился с ошибкой"
    return 0 if notify(text) else 1


if __name__ == "__main__":
    sys.exit(main())
