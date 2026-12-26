# G-Style App

Mobile-first PWA: React-фронтенд + Google Apps Script бэкенд (Google Sheets как БД).

## Стек

- **Frontend:** React, TypeScript (strict), Vite, Tailwind CSS, React Router, Zustand, React Hook Form, Zod, idb-keyval, Lucide React, vite-plugin-pwa
- **Backend:** Google Apps Script (V8), clasp, SpreadsheetApp, ContentService, CacheService

## Структура

```
package.json  Команды для запуска из корня проекта
frontend/   React PWA (Vite)
backend/    Apps Script (clasp, rootDir: src)
  src/Code.js         doGet, doPost
  src/Router.js       маршрутизация по action
  src/Controllers/    обработчики запросов
  src/Services/       бизнес-логика
  src/Repositories/   доступ к Google Sheets
  src/Utils/          общие утилиты (формат ответов, адреса ячеек)
.github/    инструкции Copilot
```

## API

Публичный `GET ?action=system.hello` (также GET без параметров) проверяет связь.
Остальные действия принимают только **POST** по HTTPS. Apps Script не передаёт произвольные
заголовки в обработчик. Передавайте ключ только в теле, не в URL. Для прямого запроса
из браузера используйте `Content-Type: text/plain;charset=utf-8` и JSON без дополнительных заголовков.

Примеры тел запросов (каждая строка — отдельный запрос):

```jsonl
{"action":"getUser","payload":{"accessToken":"<ключ>"}}
{"action":"getTimestamps","payload":{"accessToken":"<ключ>"}}
{"action":"syncDirectories","payload":{"accessToken":"<ключ>"}}
{"action":"syncDirectories","payload":{"accessToken":"<ключ>","timestamps":{"directoryVin":"2026-12-17T08:20:00.000Z"}}}
```

- `getUser` → `data.user` — профиль текущего сотрудника.
- `getTimestamps` → `data.timestamps` — диагностика серверного кэша, не замена локальных меток клиента.
- `syncDirectories` → `data.user` и `data.items`. При запуске приложения достаточно этого
  одного запроса. Дополнительные обращения к `getUser` и `getTimestamps` не нужны.

Для ручной проверки HEAD запустите `npm run dev` в `frontend/` и отправляйте POST
на `http://localhost:5173/g-style-app-project/gas-api` (если Vite выбрал другой порт, замените 5173).
Прокси добавляет OAuth редактора для доступа к /dev, а ключ сотрудника остаётся в теле запроса.
Для production после деплоя используйте URL /exec.

### Доступ сотрудников

Ключи создаёт и заменяет отдельный скрипт. Значение `payload.accessToken` — непустая строка,
совпадающая с ключом ровно одного работающего сотрудника с `accessEnabled: true`.
Сравнение точное, без хеширования. При замене ключа или изменении доступа обновляйте
метку сотрудников в реестре. До обновления кэша может действовать предыдущая версия.
После перехода с версии API, выдававшей ключи, замените ранее опубликованные ключи.

При неверном ключе или выключенном доступе ответ одинаковый:

```json
{"success":false,"data":null,"error":{"code":"UNAUTHORIZED","message":"Нет доступа"}}
```

Неверное тело — `INVALID_REQUEST`, неизвестное действие или неверный метод — `UNKNOWN_ACTION`.
При недоступности данных для проверки ключа — `INTERNAL_ERROR`. Не удаляйте ключ клиента
при ошибке сервера или сети. Проверяйте поле `success`, а не только HTTP-статус.

## Установка

Из корня проекта выполните `npm run setup`. Команда запускает `npm install` сначала
в `frontend/`, затем в `backend/`. У каждого проекта остаются свои зависимости и
свой `package-lock.json`. Отдельный `npm install` в корне не нужен.

Можно по-прежнему установить зависимости вручную:

```bash
cd frontend && npm install
cd ../backend && npm install
```

## Команды из корня проекта

Корневой `package.json` запускает существующие скрипты через `npm --prefix`.
Все команды по-прежнему работают и в соответствующих каталогах.

| Команда | Что делает |
| --- | --- |
| `npm run dev` | Запускает Vite с прокси к HEAD (`/dev`) |
| `npm run dev:exec` | Запускает Vite с production API (`/exec`) |
| `npm run build` | Проверяет типы и собирает фронтенд |
| `npm run preview` | Показывает собранный фронтенд локально |
| `npm run deploy:front` | Собирает фронтенд и публикует его на GitHub Pages |
| `npm run version:front` | Сравнивает версии в локальной сборке и на GitHub Pages без пересборки |
| `npm test` | Запускает локальные тесты бэкенда |
| `npm run check` | Запускает тесты бэкенда и формы «Работы», затем сборку фронтенда. Ничего не публикует |
| `npm run login` | Авторизует clasp через Google |
| `npm run push` | Загружает код бэкенда в HEAD (`/dev`) |
| `npm run deploy` | **Обновляет production-деплой** бэкенда (`/exec`) |
| `npm run deployments` | Выводит список деплоев Apps Script |
| `npm run open` | Открывает проект в редакторе Apps Script |

Аргументы передавайте после `--`, например `npm run dev -- --port 5195`
или `npm run deploy -- -d "что изменилось"`.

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

### Синхронизация справочников

Лист «НАСТРОЙКИ для ОБНОВЛЕНИЯ СПРАВОЧНИКОВ» читается с A4: A — название, B — ключ для мобильного
приложения, C — метка обновления, D — ID таблицы, E — диапазон, F — целевой лист, G — стартовая
ячейка, H — тип Монитора. Реестр и источники читаются без записи: метки в C меняет внешний скрипт.

`POST syncDirectories` всегда использует тип Монитора `МОБИЛЬНЫЙ`, независимо от
`Monitor_Type`, `monitorType` и `localization`. Возвращает только доступные этому типу источники
с ключом из колонки B, указанным в `CONFIG.DIRECTORIES.SYNC.SCHEMAS`. Пустые и неизвестные
ключи пропускаются без загрузки данных. В `items` и `timestamps` используются одни и те же ключи:
`directoryEmployees`, `directoryMaterials`, `directorySkillsMatrix`,
`directoryCarModels`, `directoryVin`, `directoryCarWash`, `directoryOpenOrders`, `directoryStock`.

Первый запрос отправляйте без меток. Затем передавайте в `payload.timestamps`
объект с метками успешно сохранённых справочников (строки или `null`), без повторного JSON-кодирования.
Метки `timestamp` возвращаются в ISO 8601 UTC. Время без смещения в колонке C интерпретируется
в часовом поясе Установочной таблицы, а не скрипта или клиента. Фронт должен передавать точную строку из ответа.
При пустой C возвращается `timestamp: null`: запись не кэшируется, источник читается заново.
Если изменений нет, `data.items` — пустой объект, но `data.user` возвращается всегда.
Пример одного изменившегося справочника (профиль и метаданные сокращены):

```json
{
  "success": true,
  "data": {
    "user": { "employee": "Дима", "accessEnabled": true },
    "items": {
      "directoryVin": {
        "status": "success",
        "directory": "VIN",
        "_source": "cache",
        "timestamp": "2026-12-17T09:00:00.000Z",
        "data": [{ "plateNumber": "ABC123", "vin": "WVW123456789", "carBrandModel": "Volkswagen Golf" }]
      }
    }
  },
  "error": null
}
```

#### Алгоритм кэширования

- Для каждого активного ключа проверяются метка и все части готовой записи в Script Cache.
  Если все метки совпадают с клиентскими, обращений к Sheets нет.
- При отсутствии или несовпадении метки фронта реестр читается один раз на запрос.
  Если метка реестра совпала с кэшем, возвращаются готовые объекты (`_source: "cache"`).
  При изменении метки или неполной записи источник перечитывается (`_source: "sheet"`),
  даже если клиент прислал актуальную метку. Поле `_source` в кэш не записывается.
- TTL сотрудников — 3 600 секунд (1 час), остальных записей — 21 600 секунд. CacheService может вытеснить запись раньше.
  Данные разбиваются на части до 96 000 байт UTF-8. Сначала записываются и проверяются
  все части новой версии, затем публикуется метка и удаляются части предыдущей версии.
- Запросы и минутный триггер используют `tryLock(0)` без ожидания. Только один процесс обновляет
  кэш. Если он занят, триггер пропускает запуск, а синхронизация возвращает нужные справочники из
  последней полной версии. Если данных не хватает, сервер читает недостающие источники
  самостоятельно, не перезаписывая кэш параллельно с другим процессом.
- Если в `syncDirectories` метка `timestamps.directoryEmployees` отсутствует или отличается
  от кэша, сервер сначала читает реестр. Когда метка в реестре изменилась, он перечитывает
  сотрудников и только затем проверяет ключ и `accessEnabled`. Это работает и без триггера,
  в том числе при повторном включении доступа и замене ключа. Остальные источники читаются
  только после разрешения доступа. Если обязательная проверка реестра или чтение новой версии
  сотрудников не удались, запрос завершается с `INTERNAL_ERROR` без данных.
- При ошибке загрузки другого справочника доступная предыдущая версия возвращается с её прежней
  меткой и `_source: "cache"`. При ошибке чтения реестра это возможно только при полном
  кэше. Следующий запуск повторит попытку. Срок хранения старой записи не продлевается.
- `getTimestamps` возвращает метки всех восьми ключей. Для отсутствующей или неполной
  записи значение — `null`. При холодном кэше `getTimestamps` и `getUser` загружают из Sheets
  только реестр и сотрудников для авторизации. При прогретом кэше `getUser` не читает данные
  остальных справочников даже из кэша.
- Если метки фронта и кэша совпадают, внешнее изменение станет видно после успешной
  проверки триггером или обновления другим запросом. При изменении настроек источника
  также необходимо менять метку в C.

#### Преобразование данных

Пустые строки исключаются. `DATA_START_ROW` — номер первой строки данных на исходном листе,
а не количество пропускаемых строк. Например, для VIN диапазоны A2:C, A3:C и A4:C требуют
пропустить соответственно 2, 1 и 0 строк независимо от текста заголовков.

| Первая строка | Справочники |
|---|---|
| 4 | `directoryCarModels`, `directoryVin`, `directoryCarWash`, `directoryOpenOrders` |
| 5 | `directoryMaterials`, `directorySkillsMatrix` |
| 6 | `directoryEmployees`, `directoryStock` |

Для сотрудников стартовая строка применяется до фильтрации по статусу «Работает». В серверном кэше
12 полей без должности, включая исходный `accessToken`. В ответах API у сотрудников и в `user`
только 11 полей: `accessToken` исключается перед отправкой.
В массиве «МОБИЛЬНЫЙ» для сотрудников после `bufferAccumulated` должен идти столбец `storageZone`.
Для «МОЙКИ» (`directoryCarWash`) используется только `G2:I11` исходного листа. Строки 2–3 — заголовки,
в строках 4–11 поле `carWashRequiredService` берётся из G (объединение G:H), а `orderLimit` — из I.
Этот блок кэшируется так же, как остальные справочники, независимо от ширины диапазона в реестре.

#### Типы полей syncDirectories

Тип определяется схемой `FIELDS`, а не содержимым ячейки. Бекенд получает отображаемые значения
Sheets: формат ячейки должен показывать нужную точность и ведущие нули идентификаторов.

| Справочник | Поля по типам |
|---|---|
| `directoryEmployees` | **string:** employee, gmail, status, storageZone · **boolean:** accessEnabled, showWorkVolume, materialWriteOff, bufferLimitsEnabled · **integer:** historyDays · **decimal:** bufferLimit, bufferAccumulated |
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

### Триггер и диагностика

После загрузки кода в Apps Script один раз запустите `Admin_createPreloadCacheTrigger`
из редактора под аккаунтом владельца. Он заменит прежний часовой триггер этого аккаунта
на минутный. Само обновление кода не меняет интервал уже созданного триггера.
Нужен доступ к таблицам и включённый расширенный сервис Sheets v4.

- `DirectoryService_preloadCache` — если нет другого обновления, читает живой реестр,
  обновляет изменённые и неполные записи, удаляет отключённые. Можно запустить вручную.
  В журнале выполнения видны начало и длительность этапов в мс. Для сотрудников отдельно
  измеряются `directoryEmployees settings and headers` (настройки и заголовки) и
  `directoryEmployees data` (строки). Запись `start` без длительности помогает найти
  этап, на котором выполнение прервалось.
- `Admin_deletePreloadCacheTrigger` — удаляет триггер обновления.
- `Admin_inspectDirectoryCache` — сверяет кэш с реестром без записи, выводит метки и число строк.
- `Admin_diagnoseDirectories` — проверяет чтение источников и преобразование данных без кэширования.

Локальные тесты: `cd backend && npm test` (Node.js 22, без доступа к Google).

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
| `/auth` | Вход по ключу сотрудника |
| `/works` (по умолчанию) | Работы: автомобиль, работа, напарник, материалы |
| `/history` | История работ и авансов |
| `/advance` | Аванс (деньги и материалы) |

```
frontend/src/
  app/                 App.tsx — роутер
  assets/              icons/ (SVG-иконки как React-компоненты, currentColor), images/logo.png
  components/layout/   AppLayout, TopBar, BottomNav, Toast
  components/ui/       Card, FormField (+ красная ошибка под полем), TextInput, SelectField, Button …
  features/            auth, works, advance, history, materials (общий блок материалов)
  mocks/               демо-данные из эскиза (автомобили для истории, каталог авансов, история)
  store/               Zustand: история и итог за месяц, пользователь, тост
  hooks/ utils/ types/
```

- Формы: React Hook Form + Zod (`zodResolver`). Ошибки показываются тостом (тексты эскиза) и красной подписью под полем.
- Профиль сотрудника берётся из API. «Работы» использует синхронизированные справочники из IndexedDB. Сохранение работ локальное: объект для единого реестра выводится в консоль, напарники запоминаются по пользователю и группе работ. История и списки авансов пока демонстрационные.
- Цвета и размеры повторяют эскиз; для эскизного `@media (max-width:360px)` задан вариант Tailwind `narrow:` (стандартный `max-[360px]` строго «меньше»).
- GitHub Pages: при сборке создаётся `404.html` (`vite.spa-fallback.ts`), который возвращает прямые ссылки на `/history`, `/advance` в SPA вместе с query и hash.

### Вход и синхронизация

При запуске приложение берёт ключ из ссылки вида `/g-style-app-project/?accessToken=<ключ>`.
Только если параметра нет, используется `localStorage` (`g-style.accessToken`).
При смене ключа справочники загружаются без старых меток и заменяют прежний кеш после успешной
синхронизации. Параметр удаляется из адресной строки до запуска
роутера. Не публикуйте такие ссылки: исходный URL может попасть в журналы хостинга.
Без ключа любой маршрут ведёт на `/auth`. Введите 64 символа и нажмите «Войти» либо нажмите
иконку вставки для автоматического входа (нужен доступ к буферу обмена).

Вход и восстановление сессии выполняются через POST `syncDirectories` с таймаутом 20 секунд.
В IndexedDB (`g-style-directories`, хранилище `directories`) массивы записываются под ключами
справочников, метки — под `timestamp:<ключ справочника>` в той же транзакции. Для сотрудников используется метка
`timestamp:directoryEmployees:v2`, чтобы повторно загрузить данные со складской зоной.
При повторном запуске передаются только локальные метки. При ошибке сети или сервера можно
повторить запрос без потери сессии. Выход и `UNAUTHORIZED` очищают ключ и кеш справочников.

### Настройки полей

Типизированные настройки находятся в [fields.ts](frontend/src/config/fields.ts).
`required` управляет звёздочкой и проверкой при сохранении. Для пары Гос № / VIN правило
`vehicle.required` означает «хотя бы одно». Валюта проверяется при вводе суммы, поля
материала в «Авансе» — только в начатой строке. В «Работах» при `materialWriteOff = true`
обязательны все добавленные строки (от 1 до 10); количество проверяется по сумме для каждой партии. `allowCustomValue` разрешает собственное значение
вместо варианта из списка (по умолчанию только для Гос № и VIN).
`clearable` разрешает очистить выбор независимо от обязательности. При очистке пользователем
`SelectField` вызывает `onChange` с пустой строкой или массивом, затем необязательный
`onClear`. Программный сброс формы не вызывает `onClear`.

Ввод фильтрует варианты. ↑/↓ и Home/End перемещают выделение, Enter выбирает выделенный
или единственный вариант, Esc отменяет поиск, Tab переводит фокус дальше.
При мультивыборе повторное нажатие снимает отметку, не закрывая список.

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

Публикация на [GitHub Pages](https://gstyleerp.github.io/g-style-app-project/) запускается
вручную из корня проекта:

```bash
npm run deploy:front
```

Команда собирает **локальную** версию фронтенда, включая незакоммиченные изменения.
При сборке в консоль выводится номер вида `G-Style: v26.12.25-163104` (дата и местное
время сборки, `vГГ.ММ.ДД-ЧЧММСС`). Сравните его с номером под логотипом на экране
авторизации или в шапке приложения: там отображается версия запущенного кода.
В режиме разработки вместо номера показано `dev`.

Только после успешной сборки `gh-pages` создаёт коммит с содержимым `frontend/dist/`
и файлом `.nojekyll` и отправляет его в ветку `gh-pages` на `origin`.
Переключать ветки не нужно. Обычный push в `master` не обновляет сайт.
Команда `npm run deploy` **из корня** по-прежнему публикует только бэкенд.

### Проверка опубликованной версии

При сборке в `frontend/dist/version.json` записывается только номер версии.
После публикации он доступен [на GitHub Pages](https://gstyleerp.github.io/g-style-app-project/version.json).
Приложение не запрашивает этот файл, а Service Worker не кеширует его.

Из корня проекта запустите `npm run version:front`. Для дополнительной проверки SHA-256
каждого локального файла сборки против опубликованного запустите
`npm run version:front -- --verify`. При несовпадении или ошибке команда вернёт ненулевой код.
Проверка не пересобирает проект: повторный `npm run build` создаст уже другой номер.

### Первая публикация

1. Установите зависимости (`npm run setup`), проверьте доступ на запись в `origin`
   и адрес production API (`VITE_API_URL` с окончанием `/exec` в `frontend/.env.production.local`).
   Базовый путь по умолчанию — `/g-style-app-project/`.
2. Запустите `npm run deploy:front`. Ветка `gh-pages` появится на GitHub автоматически.
   Не создавайте её из `master`.
3. В [Settings → Pages](https://github.com/gstyleerp/g-style-app-project/settings/pages)
   выберите **Deploy from a branch → gh-pages → / (root)** и нажмите **Save**.
4. Дождитесь публикации и проверьте вход в приложение и обновление страницы на вложенном маршруте.

Для следующих публикаций достаточно повторить `npm run deploy:front`.
Собственный workflow не нужен: GitHub Pages обрабатывает обновления ветки `gh-pages`
встроенным процессом, статус которого виден на вкладке **Actions**.
