# G-Style App

Mobile-first PWA: React-фронтенд + Google Apps Script бэкенд (Google Sheets как БД).

## Стек

- **Frontend:** React, TypeScript (strict), Vite, Tailwind CSS, React Router, Zustand, React Hook Form, Zod, idb-keyval, Lucide React, vite-plugin-pwa
- **Backend:** Google Apps Script (V8), clasp, SpreadsheetApp, ContentService, CacheService

## Структура

```
frontend/   React PWA (Vite)
backend/    Apps Script (clasp, rootDir: src)
  src/Code.js         doGet / doPost
  src/Router.js       маршрутизация по action
  src/Controllers/    обработчики запросов
  src/Services/       бизнес-логика
  src/Repositories/   доступ к Google Sheets
  src/Utils/          общие утилиты (формат ответов, ApiError)
.github/    инструкции Copilot
```

## API

Единый JSON-контракт:

```json
{ "success": true, "data": {}, "error": null }
{ "success": false, "data": null, "error": { "code": "ERROR_CODE", "message": "..." } }
```

- Чтение: `GET <exec-url>?action=<name>&...`
- Мутации: `POST <exec-url>`, `Content-Type: text/plain`, тело `{ "action": "...", "payload": {} }`
  (`text/plain` — «простой» запрос без CORS preflight, который Apps Script не поддерживает)

Доступные действия: `system.hello` (GET) — тестовая проверка связи.

## Установка

```bash
cd frontend && npm install
cd ../backend && npm install
```

## Backend (Apps Script + clasp)

clasp установлен **локально** как devDependency, поэтому команда `clasp` напрямую в терминале не находится
(она не в `PATH`). Запускайте через npm-скрипты или `npx`:

```bash
cd backend
npm run login                       # один раз, OAuth в браузере (= npx clasp login)
npm run push                        # загрузить src/ в HEAD (/dev), прод не затрагивается
npm run deploy -- -d "что изменилось"   # новая версия в прод-деплое "hello test" (/exec), URL не меняется
npm run deployments                 # список деплоев и их ID
```

`npm run deploy` обновляет существующий деплой по `--deploymentId` из `backend/package.json` (скрипт `deploy`).
Чтобы переключиться на другой деплой: `npm run deployments`, скопируйте нужный ID и замените его в скрипте `deploy`.
Новый деплой с новым URL создаётся только командой `npx clasp deploy -d "описание"` (без `--deploymentId`).

- `backend/.clasp.json` содержит `scriptId` (это конфигурация, не секрет).
- Файл `~/.clasprc.json` с токенами **никогда не коммитится**.
- Для работы clasp включите Apps Script API: https://script.google.com/home/usersettings
- Web App: Execute as — *Me*, Who has access — *Anyone* (задано в `src/appsscript.json`).
  URL деплоя: `https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`.

## Frontend

```bash
cd frontend
npm run dev        # режим development → HEAD-деплой (/dev) через dev-прокси Vite
npm run dev:exec   # режим exec → прод-деплой (/exec), анонимный доступ, без Google-прав
npm run build      # tsc + production-сборка в dist/ (режим production → /exec)
npm run preview
```
Адрес: http://localhost:5173/g-style-app-project/

### Режимы и переменные окружения

URL бэкенда берётся из gitignored-файлов режима (создайте их по образцу `.env.example`):

| Файл | Команда | Переменные |
| --- | --- | --- |
| `.env.development.local` | `npm run dev` | `GAS_DEV_URL=.../dev`, `VITE_API_URL=/g-style-app-project/gas-api` |
| `.env.exec.local` | `npm run dev:exec` | `VITE_API_URL=.../exec` |
| `.env.production.local` | `npm run build` | `VITE_API_URL=.../exec` |

`.env.local` имеет приоритет над режимными файлами, поэтому `VITE_API_URL` в нём задавать нельзя.

### Dev-прокси для `/dev`

`/dev` доступен только редакторам скрипта и не отдаёт CORS-заголовки, поэтому `fetch` из браузера на него не работает.
В режиме `development` (`vite.dev-proxy.ts`) dev-сервер Vite проксирует запросы `/g-style-app-project/gas-api` на `GAS_DEV_URL`
и добавляет OAuth-токен из `~/.clasprc.json` (создаётся `npx clasp login`; путь можно переопределить через `CLASP_RC_PATH`).
Токен используется только в Node-процессе dev-сервера, в браузер не передаётся и в git не попадает.
Не запускайте dev-сервер с `--host`: прокси действует от вашего Google-аккаунта. Если токен истёк или отозван — выполните `npx clasp login`.

| Переменная | Описание |
| --- | --- |
| `VITE_API_URL` | URL API для клиента: `.../exec` или путь dev-прокси |
| `GAS_DEV_URL` | URL `/dev` для dev-прокси (без префикса `VITE_`, в клиент не попадает) |
| `VITE_APP_BASE_PATH` | Базовый путь приложения (GitHub Pages: `/g-style-app-project/`) |

Все `VITE_*` переменные попадают в клиентский код — секреты в них хранить нельзя.
`.env.local` исключён из git.

## Деплой frontend

Планируется GitHub Pages (`dist/`) через GitHub Actions; workflow пока не настроен.
