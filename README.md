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

`system.hello` (GET) — тестовая проверка связи. Действия Мониторов ниже используют собственный контракт.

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

- Все настройки бэкенда (ID таблицы, названия/ID листов, диапазоны, константы) хранятся в одном месте — `backend/src/Config.js` (объект `CONFIG`). Перед использованием таблицы укажите `CONFIG.SPREADSHEET.ID`.
- `backend/.clasp.json` содержит `scriptId` (это конфигурация, не секрет).
- Файл `~/.clasprc.json` с токенами **никогда не коммитится**.
- Для работы clasp включите Apps Script API: https://script.google.com/home/usersettings
- Web App: Execute as — *Me*, Who has access — *Anyone* (задано в `src/appsscript.json`).
  URL деплоя: `https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`.

### Синхронизация справочников (API для Мониторов)

Перенесено из старого скрипта (файл «08. WEB APP API СЕРВЕР СИНХРОНИЗАЦИИ СПРАВОЧНИКОВ» и зависимости). Для совместимости с текущими Мониторами эти действия сохранили старые имена и отдают **исходный JSON без обёртки** `{success, data, error}`:

- `?action=getTimestamps[&Monitor_Type=...]` (действие по умолчанию, если `action` не указан)
- `?action=getDirectoryData&directory=...[&Monitor_Type=...]`
- `?action=getBatchData&directories=A|B|C[&Monitor_Type=...]`

Настройки (ID Установочной таблицы, листы, TTL и ключи кэша, триггер) — в `backend/src/Config.js`. Нужен доступ аккаунта-владельца деплоя к Установочной таблице; в манифесте включён расширенный сервис Sheets v4.

Лист «НАСТРОЙКИ для ОБНОВЛЕНИЯ СПРАВОЧНИКОВ» читается с A4: A — название, B — ключ для мобильного
приложения, C — метка обновления, D — ID таблицы, E — диапазон, F — целевой лист, G — стартовая
ячейка, H — тип Монитора. В ответах трёх действий выше ключ из B не передаётся.

### Мобильная синхронизация справочников

`GET ?action=getChangedData` всегда использует тип Монитора `МОБИЛЬНЫЙ`, независимо от
`Monitor_Type`, `monitorType` и `localization`. Возвращает только доступные этому типу источники
с ключом из колонки B, указанным в `CONFIG.DIRECTORIES.CHANGED_DATA.SCHEMAS`. Пустые и неизвестные
ключи пропускаются без загрузки данных. В `items` и `timestamps` используются одни и те же ключи:
`directoryEmployees`, `directoryMaterials`, `directorySkillsMatrix`,
`directoryCarModels`, `directoryVin`, `directoryCarWash`, `directoryOpenOrders`, `directoryStock`.

Первый запрос отправляйте без меток. Затем передавайте в параметре `timestamps` URL-кодированный
JSON-объект, например `encodeURIComponent(JSON.stringify({ directoryVin: '2026-12-17T08:20:00.000Z' }))`.
Метки `timestamp` возвращаются в ISO 8601 UTC. Время без смещения в колонке C интерпретируется
в часовом поясе Установочной таблицы, а не скрипта или клиента. Для совместимости можно передать
и прежнее отображаемое значение метки из C. Если метка в C пустая, ответ содержит `timestamp: null`
и справочник возвращается при каждом запросе.
Отсутствующая или устаревшая метка означает, что справочник нужно загрузить. Если изменений нет,
ответ — `{"status":"success","items":{}}`. Пример одного изменившегося справочника (часть метаданных опущена):

```json
{
  "status": "success",
  "items": {
    "directoryVin": {
      "status": "success",
      "directory": "VIN",
      "timestamp": "2026-12-17T09:00:00.000Z",
      "data": [{ "plateNumber": "ABC123", "vin": "WVW123456789", "carBrandModel": "Volkswagen Golf" }]
    }
  }
}
```

Строки преобразуются в объекты только при подготовке ответа. Кэш и другие действия по-прежнему
используют двумерные массивы. Пустые строки исключаются. `DATA_START_ROW` — номер первой строки данных на исходном листе,
а не количество пропускаемых строк. Например, для VIN диапазоны A2:C, A3:C и A4:C требуют
пропустить соответственно 2, 1 и 0 строк независимо от текста заголовков.

| Первая строка | Справочники |
|---|---|
| 4 | `directoryCarModels`, `directoryVin`, `directoryCarWash`, `directoryOpenOrders` |
| 5 | `directoryMaterials`, `directorySkillsMatrix` |
| 6 | `directoryEmployees`, `directoryStock` |

Для сотрудников стартовая строка применяется до фильтрации по статусу «Работает». В выгрузке
11 полей без должности, первое поле — `employee`; `accessToken` передаётся без маскирования.
При пересборке справочника материалов очистка и запись начинаются с A5, сохраняя ключи в строке 4.

Для «МОЙКИ» (`directoryCarWash`) используется только `G2:I11` исходного листа. Строки 2–3 — заголовки,
в строках 4–11 поле `carWashRequiredService` берётся из G (объединение G:H), а `orderLimit` — из I.
Если диапазон в реестре отличается, мобильная выгрузка читает этот блок отдельно, не меняя общий кэш.

#### Типы полей getChangedData

Тип определяется схемой `FIELDS`, а не содержимым ячейки. Бекенд получает отображаемые значения
Sheets: формат ячейки должен показывать нужную точность и ведущие нули идентификаторов.

| Справочник | Поля по типам |
|---|---|
| `directoryEmployees` | **string:** employee, gmail, accessToken, status · **boolean:** accessEnabled, showWorkVolume, materialWriteOff, bufferLimitsEnabled · **integer:** historyDays · **decimal:** bufferLimit, bufferAccumulated |
| `directoryMaterials` | **string:** ServiceGroup, materialName, TMCType, writeOffType · **decimal:** minStockLimit, maxStockLimit, soundproofingRetail · **boolean:** useBuffer |
| `directorySkillsMatrix` | **boolean:** masterWriteOff, defectEnabled · **string:** ServiceGroup, Services, employee · **percent:** skillPercent, plannedCarWashMargin · **decimal:** carWasherSalary, carWashMaterialsCost |
| `directoryCarModels` | **string:** carBrandModel |
| `directoryVin` | **mixed:** plateNumber · **string:** vin, carBrandModel |
| `directoryCarWash` | **string:** carWashRequiredService · **integer:** orderLimit |
| `directoryOpenOrders` | **integer:** orderNumber · **mixed:** plateNumber · **string:** vin, carWashRequiredService |
| `directoryStock` | **date:** receiptDate · **mixed:** lastRecordId · **string:** materialName, supplier, comment, storageZone, master · **integer:** NR · **decimal:** purchasedQty, purchasedCost, price, writtenOffQty, writtenOffCost, stockQty, stockCost |

- `string` и `mixed` — строки без автоматического распознавания чисел или логических значений.
  Пустое значение — `""`. Для остальных типов пустая ячейка даёт `null`, не ноль и не `false`.
- `boolean` — `true` или `false`. Распознаются TRUE/FALSE, ИСТИНА/ЛОЖЬ, ДА/НЕТ и 1/0 без учёта регистра и крайних пробелов.
- Числа допускают запятую или точку в дробной части и пробелы между группами тысяч.
  `integer` — безопасное целое JavaScript без округления. `decimal` округляется до сотых,
  при равном расстоянии — от нуля: `-1,235` → `-1.24`. В JSON конечные нули не сохраняются.
- `percent` — коэффициент без округления до сотых: `9,5%` → `0.095`. Без знака % число уже считается коэффициентом.
- `date` — календарный день `YYYY-MM-DD` без сдвига часового пояса. Вход: `ДД.ММ.ГГГГ` или `YYYY-MM-DD`.

Некорректное значение даёт `status: "error"` только у соответствующего справочника, без `data` и
`timestamp`. Сообщение об ошибке поля содержит номер исходной строки и ключ, но не значение ячейки.

При переходе на новую схему полей запросите полную выгрузку без `timestamps`.
Сохраняйте новую метку только для успешно полученных данных.

### Складские операции Мониторов (POST)

Сервер Монитора отправляет JSON `{ "action": "...", "token": "...", "payload": {...} }` в теле POST.
Ответы сохраняют исходное поле `status` без обёртки PWA. Технические токены не передаются в URL или frontend.

- `registerWarehouse`: `version: 1`, `registrationRequestId`, `monitorSpreadsheetId`, `requestedAt` (Unix-время в мс), `mode`, `portals`.
  В режимах `РЕГИСТРАЦИЯ` и `РЕЖИМ РЕГИСТРАЦИИ` для каждого портала передаются до 20 строк:
  `ER` — 51 колонка, `RDM` — 18 (или прежние 17), `RP` — 2, `NM` — 5.
  В режиме `РЕЖИМ РЕДАКТИРОВАНИЯ` допустимы только `ER` и `RDM` с дополнительной последней колонкой источника (`ЕР` или `РДМ`).
  При повторе отправляйте тот же пакет, включая ID и время. `COMPLETED` с `warnings` означает, что запись уже выполнена.
  При `UNKNOWN` или `RECOVERY_REQUIRED` не создавайте новый запрос взамен исходного.
- `deleteWarehouseOperations`: ровно пять полей в `payload` — `source: "WAREHOUSE"`, `requestId`,
  `monitorSpreadsheetId`, `monitorToken`, `selected` (например, `{"ЕР":["id-1"],"РДМ":["id-2"]}`).
  Меняет статус, не удаляет строки физически, корректирует остатки. Проверяйте `results` по каждой записи.
  При `DELETE_PENDING` сохраняется план для сверки и продолжения без слепого повтора записи.

**Подготовка проекта и переключение**

1. Проверьте владельца развёртывания, ID Монитора и склада и адрес уведомлений в [Config.js](backend/src/Config.js).
   В Script Properties целевого проекта задайте `WEB_APP_TOKEN` и `STOCK_DELETE_WAREHOUSE_TOKEN`, совпадающие с ключами Монитора.
   Они не переносятся через clasp. Не сохраняйте их в Git.
2. От имени владельца выполните `Admin_checkRegistrationReadiness` в редакторе Apps Script и подтвердите разрешения Google.
   Проверка читает настройки, АДМИНКУ, опубликованную схему из «Структура Реестров» D1 и заголовки реестров, но не пишет в них.
   Публикация самой схемы остаётся в исходном проекте. Проверьте доступ на запись к книгам реестров, складу и Установочной таблице.
3. До переключения закройте незавершённые запросы старого проекта. Не используйте два регистратора одновременно:
   ScriptLock, Script Properties (включая историю повторов) и кэш раздельны, а таблицы общие. Не переотправляйте старые пакеты в новый проект.
4. При аварии владельцу доступны `Admin_readRegistrationRecoveryDiagnostic` и, только после ручной сверки и восстановления,
   `Admin_confirmRegistrationRecovery`. Для продолжения сохранённого удаления — `Admin_resumeMaterialDeletionRecovery`.
   Эти функции не публикуются как HTTP-действия.

Локальная проверка: `cd backend && npm test` (Node.js 22, без обращений к Google и без отправки писем).

### Ручные утилиты и триггер кэша

`backend/src/Admin.js` — функции `Admin_*` для ручного запуска из редактора Apps Script (в Web App не доступны). CacheService хранит данные максимум 6 часов, поэтому для их прогрева есть триггер:

- `Admin_createPreloadCacheTrigger` — создаёт (с заменой существующего) часовой триггер на `DirectoryService_preloadCache`;
- `Admin_deletePreloadCacheTrigger` — удаляет его;
- `Admin_inspectDirectoryCache` — выводит в лог (Execution log) содержимое кэша справочников: есть ли запись, размер, актуальность метки времени относительно реестра, число строк×столбцов и превью. Только чтение, кэш не меняет;
- `Admin_diagnoseDirectories` — для каждой строки реестра проверяет доступность таблицы-источника и чтение диапазона; помогает найти причину ошибок вроде «Диапазон не найден».

Интервал и обработчик заданы в `CONFIG.TRIGGERS.PRELOAD_CACHE`.

## Frontend

```bash
cd frontend
npm run dev        # режим development → HEAD-деплой (/dev) через dev-прокси Vite
npm run dev:exec   # режим exec → прод-деплой (/exec), анонимный доступ, без Google-прав
npm run build      # tsc + production-сборка в dist/ (режим production → /exec)
npm run preview
```
Адрес: http://localhost:5173/g-style-app-project/

### Структура интерфейса

Мобильный интерфейс перенесён с эскиза `GSTYLE_Mobile_Prototype_v11_cards.html` (React Router, `basename` = `VITE_APP_BASE_PATH`):

| Маршрут | Экран |
| --- | --- |
| `/works` (по умолчанию) | Работы: автомобиль, работа, напарник, материалы |
| `/history` | История работ и авансов |
| `/advance` | Аванс (деньги и материалы) |

```
frontend/src/
  app/                 App.tsx — роутер
  assets/              icons/ (SVG-иконки как React-компоненты, currentColor), images/logo.png
  components/layout/   AppLayout, TopBar, BottomNav, Toast
  components/ui/       Card, FormField (+ красная ошибка под полем), TextInput, SelectField, Button …
  features/            works, advance, history, materials (общий блок материалов)
  mocks/               демо-данные из эскиза (автомобили, сотрудники, каталог, история)
  store/               Zustand: история и итог за месяц, пользователь, тост
  hooks/ utils/ types/
```

- Формы: React Hook Form + Zod (`zodResolver`). Ошибки показываются тостом (тексты эскиза) и красной подписью под полем.
- Данные пока демонстрационные (в памяти), бэкенд к ним не подключён; пользователь в шапке и кнопка выхода — только визуал до подключения авторизации.
- Цвета и размеры повторяют эскиз; для эскизного `@media (max-width:360px)` задан вариант Tailwind `narrow:` (стандартный `max-[360px]` строго «меньше»).
- GitHub Pages: при сборке создаётся `404.html` (`vite.spa-fallback.ts`), который возвращает прямые ссылки на `/history`, `/advance` в SPA вместе с query и hash.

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
