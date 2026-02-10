# NUDE Bar Telegram Mini App (MVP)

Монорепо с Mini App и API для бронирования столов в NUDE Bar. MVP покрывает основной фокус — бронирование со схемой зала — и основные разделы меню бота.

## Структура

```
/apps/web  - Telegram Mini App (React + Vite + TypeScript)
/apps/api  - Backend (Express + Prisma + Postgres)
```

## Быстрый старт (локально)

### 1) API

```bash
cd apps/api
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

### 2) Web

```bash
cd apps/web
npm install
npm run dev
```

Mini App доступен на `http://localhost:5173`.

## Деплой (общий план)

1. Поднять Postgres (VPS/Render/Fly).
2. Заполнить переменные окружения из `.env.example`.
3. Собрать API и Web.
4. Настроить reverse proxy и HTTPS.
5. Указать `BASE_URL` API на публичный домен Mini App.

## Конфигурации

В API:

- `BOOKING_DURATION_MIN` — длительность брони (минуты).
- `MAX_GUESTS` — глобальный лимит гостей.
- `TELEGRAM_BOT_TOKEN` — токен бота.
- `ADMIN_CHAT_ID` — чат для уведомлений (банкет/отзыв).
- `DEV_BYPASS_AUTH` — упрощённая авторизация для локальной разработки.
- `GS_WEBAPP_URL` — URL Web App из Apps Script (Google Sheets).
- `GS_API_KEY` — ключ доступа для Apps Script.

В Web:

- `VITE_API_BASE_URL` — адрес API (по умолчанию `http://localhost:4000`).

## Seed данные

В `apps/api/prisma/seed.ts` заданы 8 столов (1–8) с координатами overlay и вместимостью.

## Допущения MVP

- Слоты времени: 18:00–23:00 с шагом 1 час.
- Длительность бронирования: 120 минут (настраивается через `BOOKING_DURATION_MIN`).
- Отмена доступна из списка “Мои брони”.
- Таймзона берётся из сервера (важно на деплое).

## Взаимодействие с ботом

Mini App можно открывать из бота по ссылке:

```
https://your-domain/app?section=booking
```

Внутри Mini App можно навигировать к нужному разделу.

## Google Sheets / Apps Script (если хотите общий источник с ботом)

Смотри файл с чек-листом, кодом Apps Script и примерами запросов: `GOOGLE_SHEETS_SETUP.md`.
