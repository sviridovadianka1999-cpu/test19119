# Google Sheets интеграция (Apps Script) — быстрые настройки

Этот файл — шпаргалка, чтобы подключить Mini App к вашей таблице Google Sheets
через Apps Script Web App и сразу понимать, какие запросы нужны.

## 1) Что нужно подготовить

1. **Google Sheet** с бронированиями.
2. **Google Apps Script Web App** (единый URL).
3. **ID таблицы** и **имя листа**.
4. **API‑ключ**, который вы укажете в Apps Script и в `.env` API.

### Формат таблицы (колонки)

```
A: Дата и Время   (DD.MM.YYYY HH:MM или DD.MM.YYYY HH:MM:SS)
B: Стол           (номер стола)
C: Имя
D: Телефон
E: Тг айди        (Telegram user id)
F: Гости          (число)
```

## 2) Web App (Apps Script) — один endpoint

Единый endpoint вида:

```
https://script.google.com/macros/s/XXXXX/exec
```

Он принимает `action=...` и параметры, и отвечает JSON.
В проекте есть готовый файл с кодом: `APPS_SCRIPT_WEBAPP.gs`.

### Обязательные действия и параметры

#### `action=getByTgId`
Получить текущую бронь пользователя.

```
GET <GS_URL>?action=getByTgId&tgid=12345&key=ВАШ_КЛЮЧ
```

Ответ:
```json
{ "ok": true, "reservation": { "datetime": "...", "table": "7", "name": "...", "phone": "...", "tgid": "12345" } }
```

#### `action=availability`
Проверка свободных столов на дату (занятость по дню, а не по времени).

```
GET <GS_URL>?action=availability&datetime=31.01.2026 20:00&key=ВАШ_КЛЮЧ
```

Ответ:
```json
{ "ok": true, "dateKey": "31.01.2026", "tables": [ { "table": 1, "free": true }, ... ] }
```

#### `action=create`
Создать бронь.

```
GET <GS_URL>?action=create&datetime=31.01.2026 20:00&table=7&name=Илья&phone=+7999...&tgid=12345&guests=3&key=ВАШ_КЛЮЧ
```

Ответы ошибок:
- `already_booked` — у tgId уже есть бронь
- `table_busy` — стол занят на этот день

#### `action=update`
Изменить бронь по tgid.

```
GET <GS_URL>?action=update&tgid=12345&datetime=31.01.2026 21:00&table=6&name=Илья&phone=+7999...&guests=3&key=ВАШ_КЛЮЧ
```

#### `action=delete`
Удалить бронь по tgid.

```
GET <GS_URL>?action=delete&tgid=12345&key=ВАШ_КЛЮЧ
```

## 3) Правила в Apps Script (обязательно)

1. **Один tgId — одна активная бронь**.
2. **Один стол — одна бронь на дату** (весь день занят).
3. Все проверки на сервере.
4. В `create/update/delete` использовать `LockService` для защиты от гонок.
5. `dateKey` всегда в формате `DD.MM.YYYY`.

## 4) Как связать Mini App с Apps Script

### Вариант A (рекомендуется): через Express-прокси

Чтобы избежать CORS (особенно в Telegram WebView), Mini App ходит **в Express**,
а Express — в Apps Script.

Минимальная схема:

```
Mini App -> http://localhost:4000/availability?date=2026-01-31&time=20:00&guestCount=3
Express -> https://script.google.com/macros/s/XXXXX/exec?... -> JSON
```

### Вариант B: напрямую из фронта

Возможны CORS-ошибки. Использовать только если работает.

## 5) Что нужно указать в настройках проекта

Заполни эти значения у себя (пример):

```
GS_WEBAPP_URL=https://script.google.com/macros/s/XXXXX/exec
GS_API_KEY=ВАШ_КЛЮЧ
```

## 6) Проверочный чек-лист

- [ ] `getByTgId` возвращает бронь по tgId
- [ ] `availability` показывает `free=true/false` на дату
- [ ] `create` не даёт бронь на занятый стол и не даёт вторую бронь по tgId
- [ ] `update` не позволяет пересадить на занятый стол
- [ ] `delete` удаляет строку из таблицы

## 7) Быстрый старт (очень коротко)

1. Откройте файл `APPS_SCRIPT_WEBAPP.gs` и вставьте код в Apps Script.
2. Внутри файла замените `SCRIPT_API_KEY` на ваш ключ.
3. Опубликуйте Web App (Execute as: **Me**, доступ: **Anyone**).
4. В `.env` API заполните:

```
GS_WEBAPP_URL=<URL Web App>
GS_API_KEY=<тот же ключ>
```

## 8) Примеры curl (проверка Apps Script)

```bash
curl "<GS_URL>?action=availability&datetime=31.01.2026 20:00&key=ВАШ_КЛЮЧ"
```

```bash
curl "<GS_URL>?action=getByTgId&tgid=12345&key=ВАШ_КЛЮЧ"
```

```bash
curl "<GS_URL>?action=create&datetime=31.01.2026 20:00&table=7&name=Илья&phone=+7999...&tgid=12345&guests=3&key=ВАШ_КЛЮЧ"
```

```bash
curl "<GS_URL>?action=update&tgid=12345&datetime=31.01.2026 21:00&table=6&name=Илья&phone=+7999...&guests=2&key=ВАШ_КЛЮЧ"
```

```bash
curl "<GS_URL>?action=delete&tgid=12345&key=ВАШ_КЛЮЧ"
```

## 9) Примеры curl (проверка Express API)

```bash
curl "http://localhost:4000/availability?date=2026-01-31&time=20:00&guestCount=3"
```

```bash
curl "http://localhost:4000/reservations/my" -H "Authorization: Bearer <TOKEN>"
```

Если хочешь, я могу:
- написать готовый Apps Script код под эти actions
- сделать Express-прокси
- встроить в текущий Mini App
