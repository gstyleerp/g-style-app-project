/**
 * Single place for all backend settings: spreadsheet ID, sheet names/IDs, ranges and other constants.
 * Add new backend constants here instead of hardcoding them in code.
 *
 * Read CONFIG only inside functions: Apps Script file load order is not guaranteed,
 * so other files must not use it in top-level code.
 */
const CONFIG = Config_deepFreeze({
  SPREADSHEET: {
    // Central ("Установочная") spreadsheet. ID from the URL: https://docs.google.com/spreadsheets/d/<ID>/edit
    ID: "1AiYKw3oHTyPE_J6SzPjfJhzZd2FF3KJ_Yac0oi-nS84",
  },

  API: {
    // GET requests without an action are served by this legacy directory action.
    DEFAULT_GET_ACTION: "getTimestamps",
  },

  // Logical tables (worksheets of the central spreadsheet).
  SHEETS: {
    DIRECTORY_SETTINGS: {
      NAME: "НАСТРОЙКИ для ОБНОВЛЕНИЯ СПРАВОЧНИКОВ",
      // Registry of directories: directory, timestamp, table ID, range, target sheet, start cell, monitor type.
      REGISTRY_START_CELL: "A4",
      REGISTRY_COLUMN_COUNT: 7,
    },
    EMPLOYEES: {
      NAME: "СОТРУДНИКИ",
      HEADER_ROW: 4,
      START_ROW: 4,
    },
    EMPLOYEE_MONITOR_ARRAYS: {
      NAME: "Справочник: СОТРУДНИКИ для Мониторов",
      START_ROW: 3,
      MONITOR_COL: 1,
      ARRAY_COL: 2,
    },
  },

  // Directory synchronization. CacheService TTLs are in seconds.
  DIRECTORIES: {
    CACHE: {
      REGISTRY_KEY_PREFIX: "REGISTRY_V23_",
      TIMESTAMP_KEY_PREFIX: "TS_V23_",
      DATA_KEY_PREFIX: "DATA_V23_",
      EMPLOYEE_KEY_PREFIX: "DATA_V23_EMPLOYEE_MONITOR_",
      REGISTRY_TTL_SEC: 60,
      DATA_TTL_SEC: 21600,
      MAX_PAYLOAD_LENGTH: 100000,
    },

    // Только getChangedData. Порядок KEYS соответствует колонкам исходной выгрузки.
    CHANGED_DATA: {
      MONITOR_TYPE: "МОБИЛЬНЫЙ",
      SCHEMAS: {
        directoryEmployees: {
          SOURCE: "СОТРУДНИКИ",
          KEYS: [
            "name",
            "gmail",
            "accessEnabled",
            "accessToken",
            "position",
            "showWorkVolume",
            "writeOffMaterials",
            "historyDays",
            "status",
            "bufferLimitsEnabled",
            "bufferLimit",
            "bufferAccumulated",
          ],
        },
        // HEADER_MATCH identifies an optional header row by field and displayed label.
        directoryMaterials: {
          SOURCE: "МАТЕРИАЛЫ ПО РАБОТАМ",
          HEADER_MATCH: { workGroups: "Группы работ" },
          KEYS: [
            "workGroups",
            "name",
            "itemType",
            "writeOffType",
            "minStock",
            "maxStock",
            "soundproofingRetail",
            "useBuffer",
          ],
        },
        directorySkills: {
          SOURCE: "МАТРИЦА НАВЫКОВ",
          HEADER_MATCH: { workGroup: "Группа работ", work: "Работа" },
          KEYS: [
            "masterWriteOff",
            "defectEnabled",
            "workGroup",
            "work",
            "employee",
            "skillPercent",
            "washerPay",
            "washMaterialsCost",
            "plannedMarginPercent",
          ],
        },
        directoryCarModels: {
          SOURCE: "МАРКА, МОДЕЛЬ",
          HEADER_MATCH: { makeModel: "Марка, модель" },
          KEYS: ["makeModel"],
        },
        directoryVin: {
          SOURCE: "VIN",
          HEADER_MATCH: { vin: "VIN" },
          KEYS: ["plateNumber", "vin", "makeModel"],
        },
        directoryCarWash: {
          SOURCE: "МОЙКА",
          FIXED_RANGE: "G2:I11",
          HEADER_ROWS: 2,
          COLUMN_INDEXES: [0, 2], // G:H объединены, лимит находится в I.
          KEYS: ["works", "orderLimit"],
        },
        // Один диапазон, два блока. BLOCK_HEADERS определяют начало каждого блока.
        directoryPositionsStorage: {
          SOURCE: "БАЗОВЫЕ СПРАВОЧНИКИ",
          BLOCK_HEADERS: ["Должность", "Зона хранения"],
          KEYS: ["position", "storageZone"],
        },
        directoryWorkGroups: {
          SOURCE: "БАЗОВЫЕ СПРАВОЧНИКИ",
          BLOCK_TITLE: "ГРУППЫ РАБОТ и УСЛУГИ",
          BLOCK_HEADERS: ["Название", "№ столбца в Материалах"],
          KEYS: ["name", "materialColumn"],
        },
        directoryOpenOrders: {
          SOURCE: "ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ",
          HEADER_MATCH: { vin: "VIN" },
          KEYS: ["orderNumber", "plateNumber", "vin", "washWorks"],
        },
        directoryStock: {
          SOURCE: "СКЛАДСКИЕ ОСТАТКИ",
          HEADER_MATCH: { receiptDate: "Дата прихода" },
          KEYS: [
            "receiptDate",
            "lastRecordId",
            "name",
            "supplier",
            "rollNumber",
            "purchasedQty",
            "purchasedCost",
            "price",
            "comment",
            "writtenOffQty",
            "writtenOffCost",
            "stockQty",
            "stockCost",
            "storageZone",
            "master",
          ],
        },
      },
    },
  },

  // Employee directory for Monitors: format of the coordinate arrays.
  EMPLOYEE_DIRECTORY: {
    STATUS_KEY: "Статус",
    FILTER_KEY: "Работает",
    RANGE_SEPARATOR: "\\",
    FILTER_SEPARATOR: ";",
    FILTER_LABEL: "фильтр",
  },

  REGISTRATION: {
    // Subset of manifest scopes used by the registrar; trigger management is independent.
    OAUTH_SCOPES: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/script.external_request",
      "https://www.googleapis.com/auth/script.send_mail",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
    OPTIONS: {
      stockEnabled: true,
      generateMaterialsReferenceEnabled: true,
      updateDirectoryTimestampsEnabled: true,
      loggingEnabled: true,
    },
    SERVER: {
      action: "registerWarehouse",
      tokenProperty: "WEB_APP_TOKEN",
      supplierTimestampCell: "A1",
      nextRowCell: "B1",
      adminRange: "'АДМИНКА'!E2:I6",
      lockTimeoutMs: 30000,
      maxRowsPerPortal: 20,
      primaryModes: ["РЕГИСТРАЦИЯ", "РЕЖИМ РЕГИСТРАЦИИ"], // Режим прежних и новых пакетов с сохранением их отпечатка.
      editMode: "РЕЖИМ РЕДАКТИРОВАНИЯ", // Режим регистрации изменений по ТЗ №54.
      editSources: { ЕР: "ER", РДМ: "RDM" }, // Служебные значения колонок «Источник».
      movedStatus: "Удаление вследствие Изменения", // Деактивированная запись при смене реестра.
      registries: {
        ER: {
          index: 1,
          width: 51,
          sheet: "ЕДИНЫЙ РЕЕСТР",
          col: 1,
          idColumn: 1,
          statusColumn: 5,
        }, // Статус ЕР в E.
        RDM: {
          index: 2,
          width: 18,
          legacyWidth: 17,
          sheet: "РЕЕСТР ДВИЖЕНИЯ МАТЕРИАЛОВ",
          col: 1,
          idColumn: 1,
          statusColumn: 18,
        }, // Статус РДМ в R.
        RP: { index: 3, width: 2, sheet: "Реестр Поставщиков", col: 2 },
        NM: { index: 4, width: 5, sheet: "МАТЕРИАЛЫ", col: 1 },
      },
    },
    STAGE_DIAGNOSTICS: {
      lock: "REGISTRATION_LOCK_FAILED",
      openCentral: "CENTRAL_SPREADSHEET_OPEN_FAILED",
      configuration: "REGISTRY_CONFIG_READ_FAILED",
      nextRows: "REGISTRY_NEXT_ROW_READ_FAILED",
      validation: "REGISTRY_PLAN_VALIDATION_FAILED",
      recoveryPlan: "REGISTRY_PLAN_FAILED",
      stockControl: "STOCK_CONTROL_FAILED",
      beforeWrite: "REGISTRATION_BEFORE_WRITE_FAILED",
      writeControl: "REGISTRY_WRITE_FAILED",
      stockUpdate: "STOCK_UPDATE_FAILED",
      compensation: "REGISTRATION_COMPENSATION_FAILED",
    },
    STOCK: {
      spreadsheetId: "1EwGVSd3_ypxcLEuUxx8-BbfNAGM8DGErjQhQNnmEHys",
      dataRange: "'СКЛАДСКИЕ ОСТАТКИ'!A5:O",
      readRange: "'СКЛАДСКИЕ ОСТАТКИ'!A:O",
      timestampRange: "'СКЛАДСКИЕ ОСТАТКИ'!A1",
      dateFormatRange: "'СКЛАДСКИЕ ОСТАТКИ'!A5:A5", // Формат даты наследует только A.
      reserveRows: 100,
      timeZone: "Europe/Chisinau",
      commentSeparator: " // ",
      sources: {
        ER: {
          id: 0,
          date: 3,
          type: 8,
          comment: 17,
          name: 18,
          quantity: 19,
          nr: 20,
          price: 21,
          zone: 23,
        },
        RDM: {
          id: 0,
          date: 1,
          name: 2,
          type: 4,
          supplier: 5,
          nr: 6,
          quantity: 7,
          price: 8,
          master: 11,
          zone: 12,
          comment: 13,
        },
      },
      effects: {
        Оприходование: "RECEIPT",
        Списание: "EXPENSE",
        Косяк: "EXPENSE",
        Аванс: "EXPENSE",
        "Прочие Доходы": "EXPENSE",
        Выдача: "ISSUE",
        "Оприходование/ Списание": "IGNORE",
      },
      fields: {
        receiptDate: "A5",
        lastOperationId: "B5",
        name: "C5",
        supplier: "D5",
        nr: "E5",
        purchased: "F5",
        price: "H5",
        comment: "I5",
        spent: "J5",
        balance: "L5",
        zone: "N5",
        master: "O5",
      },
      messages: {
        validation:
          "Складские проверки не пройдены. Регистрационный пакет отклонён.",
        DATE: "Не задана корректная числовая дата операции.",
        MISSING: "Материал отсутствует в складских остатках.",
        EXISTS: "Материал уже оприходован.",
        DUPLICATES: "В складе найдены несколько строк одного материала.",
        BALANCE:
          "Текущий остаток L не содержит корректного числового результата.",
        INSUFFICIENT: "Недостаточный складской остаток.",
        ISSUE_QUANTITY: "Количество Выдачи не совпадает с полным остатком.",
        MULTIPLE_ISSUES: "В пакете несколько Выдач одного материала.",
        ISSUE_EXPENSE:
          "Выдача совмещена с расходными операциями одного материала.",
        OLD_QUANTITY:
          "Прежнее движение превышает накопленное значение закупки или списания.",
        CALCULATION: "Невозможно выполнить числовой складской расчёт.",
      },
    },
    REQUEST: {
      executionOwnerEmail: "serrrval244@gmail.com", // Владелец CORE_TEST и исполнитель деплоя USER_DEPLOYING.
      prefix: "REGISTRATION_REQUEST_V1_",
      resultPrefix: "REGISTRATION_REQUEST_RESULT_V1_",
      admissionTimeoutMs: 50,
      activityMs: 360000,
      resultRetentionMs: 86400000,
      maxInitialAgeMs: 86400000,
      clockToleranceMs: 120000,
      maxRecordBytes: 8000,
      maxStoreBytes: 400000,
      maxPacketBytes: 80000, // Резерв Properties для исходного пакета при аварии, без нового хранилища.
      messages: {
        OWNER_CONFIG: "Не настроен исполнитель центрального регистратора.",
        REQUEST_METADATA:
          "Не подтверждены технические атрибуты сохранённого пакета. Требуется проверка администратора.",
        REQUEST_EXPIRED:
          "Срок безопасной первичной отправки пакета истёк. Требуется проверка состояния данных.",
        REQUEST_REUSE:
          "Тот же requestId использован для другого регистрационного пакета.",
        MONITOR_BUSY:
          "Регистрация с этого Монитора уже выполняется или ожидает выполнения. Повторный запуск отклонён.",
        WAITING: "Ожидание завершения другой регистрации…",
        LOCK_WAITING: "Ожидание доступа к регистратору…",
        UNKNOWN:
          "Результат прежней регистрации не установлен. Автоматический повтор запрещён.",
        RECOVERY_REQUIRED:
          "Требуется подтверждённое восстановление данных. Регистрация остановлена.",
        STATE_CAPACITY:
          "Не удалось безопасно сохранить техническое состояние регистрации.",
        STATE_CORRUPTED:
          "Сохранённое техническое состояние повреждено. Требуется проверка администратора.",
        REJECTION_DETAILS_LIMITED:
          "Пакет отклонён до записи. Полные подробности не сохранены.",
        ATTEMPT_OWNER:
          "Попытка регистрации больше не владеет сохранённым запросом.",
      },
    },
    RECOVERY: {
      recoveryGlobalBlockEnabled: true,
      recoveryNotificationEmails: ["opuchev@gmail.com"],
      prefix: "REGISTRATION_RECOVERY_V1_",
      dataPrefix: "REGISTRATION_RECOVERY_DATA_V1_",
      chunkChars: 1800,
      maxDiagnosticBytes: 90000,
      confirmation: "ВОССТАНОВЛЕНИЕ ПРОВЕРЕНО",
      subject: "G-Style: RECOVERY_REQUIRED — {requestId}",
      body:
        "Комплексная регистрация требует проверки.\n" +
        "requestId: {requestId}\nМонитор: {monitor}\nВремя: {at}\nЭтап: {stage}\n" +
        "Причина: {cause}\nКомпенсация: {compensation}\nДиапазоны:\n{ranges}\n\n" +
        "Порядок проверки и восстановления:\n" +
        "1. Не повторять исходную регистрацию и не удалять сохранённый пакет.\n" +
        "2. Войти в центральный проект как настроенный владелец. Сохранить копии затронутых данных.\n" +
        "3. Прочитать сохранённую диагностику Admin_readRegistrationRecoveryDiagnostic(requestId): payload, ranges, snapshots при наличии.\n" +
        "4. Проверить указанные диапазоны ЕР, РДМ, МАТЕРИАЛЫ, Реестр Поставщиков и СКЛАДСКИЕ ОСТАТКИ по operationId и снимкам.\n" +
        "5. Сопоставить текущее значение с before и values. Третье значение означает конфликт: не перезаписывать его автоматически.\n" +
        "6. Отдельно подтвердить разрешённые ручные исправления. Не трогать G/K/L/M склада и не удалять резервные строки.\n" +
        "7. Проверить согласованность всех реестров, склада и A1; зафиксировать фактически выполненное восстановление.\n" +
        "8. Только затем вызвать Admin_confirmRegistrationRecovery(requestId, confirmation) с настроенной фразой подтверждения.\n" +
        "Этот модуль не выполняет отдельного автоматического восстановления.",
      messages: {
        required:
          "Автоматическое восстановление не подтверждено. Регистрация остановлена до проверки администратора.",
        owner:
          "Подтверждение восстановления доступно только настроенному владельцу в ручном контексте.",
        confirmation: "Не подтверждена ручная проверка восстановления.",
        missing: "Не найдена сохранённая авария или неизвестный запрос.",
        resolved:
          "Ручное восстановление подтверждено. Блокировка этого запроса снята.",
        dataMissing:
          "Полная диагностика не сохранилась; требуется проверка по техническим логам и сохранённому клиентскому пакету.",
        pending: "Предыдущая запись ещё не имеет подтверждённого результата.",
      },
    },
    DELETE: {
      action: "deleteWarehouseOperations", // Закрытое действие центрального Web App.
      monitors: {
        WAREHOUSE: {
          id: "1xHAJA3aI3ovFL9jM8nWOVw0C2RpxhDQ-Ll3pU1-Gx6E", // ID Монитора кладовщика из настроек Монитора.
          tokenProperty: "STOCK_DELETE_WAREHOUSE_TOKEN", // Свойство ключа данного Монитора.
          registries: ["ЕР", "РДМ"], // Разрешённые источники для этой точки входа.
        },
      },
      urls: "'АДМИНКА'!G3:G4", // URL ЕР и РДМ в установленном порядке.
      manifest: "'Структура Реестров'!D1", // Опубликованные технические ключи ЕР и РДМ.
      header: "2:2", // Строка точных заголовков ID и статуса.
      start: "A4", // Начальная строка данных ЕР и РДМ.
      idHeader: "ID записи", // Точная метка физической колонки идентификатора.
      statusHeader: "Статус", // Точная метка физической колонки статуса.
      registrationDate: "Системная Дата регистрации", // Порядок выдач материала.
      deleted: "Удаление", // Признак выполненного логического удаления.
      protectedStatus: "Проверено", // Запрещающий изменение статус.
      sourceFields: {
        ЕР: [
          "Тип операции",
          "МАТЕРИАЛ [Наименование]",
          "МАТЕРИАЛ [NR]",
          "МАТЕРИАЛ [Количество]",
        ], // Ключи опубликованной структуры ЕР.
        РДМ: [
          "Тип операции",
          "Наименование материальных ресурсов",
          "Данные про Материал [NR]",
          "Данные про Материал [Кол-во]",
        ], // Ключи опубликованной структуры РДМ.
      },
      placementFields: {
        ЕР: ["МАТЕРИАЛ [Зона хранения]", null], // Складской №13 не записывает мастера из ЕР.
        РДМ: ["Зона хранения/  Пост", "На кого/ для Кого"], // Ключи зоны и мастера из опубликованной структуры.
      },
      pendingKey: "STOCK_DELETE_PENDING_V1", // Состояние единственного активного пакета.
      partPrefix: "STOCK_DELETE_PLAN_V1_", // Части плана активного пакета, пока он не завершён.
      writeBudgetMs: 600000, // Резерв перед повтором неподтверждённой отправки.
      fallbackRows: 20000, // Размер пакета столбцов при отказе из-за объёма ответа.
    },
    MATERIALS_REFERENCE: {
      // Точное имя листа номенклатуры в УТ. Разработчик согласует его с назначением НМ и настройками справочника.
      SOURCE_SHEET: "МАТЕРИАЛЫ",
      // A1-диапазон исходных характеристик. Меняется при согласованном изменении схемы колонок справочника.
      SOURCE_DATA_RANGE: "A4:G",
      // A1-диапазон одной строки заголовков групп. Задаёт группы, которые регистрация НМ отмечает в матрице.
      SOURCE_GROUPS_RANGE: "I3:AK3",

      // Ячейка исходного листа, содержимое которой нужно удалить.
      // Одиночный A1-адрес вспомогательной ячейки источника, очищаемой при пересборке; менять только вместе с процессом работы номенклатуры.
      CLEAR_CELL: "A1",

      // Точное имя вкладки публикуемого справочника. При переносе администратор сверяет правила GET и метку обновления.
      TARGET_SHEET: "Справочник: МАТЕРИАЛЫ по РАБОТАМ",
      // Одиночная A1-ячейка начала публикуемой матрицы. Согласовать с диапазонами чтения справочника.
      TARGET_START_CELL: "A4",

      // Ячейка целевого листа для записи даты и времени.
      // Одиночная A1-ячейка для метки публикации. Менять одновременно с источником меток Web App.
      TIMESTAMP_CELL: "A1",

      // Область начиная с стартовой ячейки и ниже отведена под справочник.
      // Другие столбцы листа не изменяются.
      // true очищает прежнюю область перед публикацией; false оставляет старые строки за новой матрицей. Меняет администратор по согласованной схеме.
      CLEAR_OLD_REFERENCE: true,
    },
    DIRECTORY_NAMES: {
      materials: ["номенклатура материалов", "материалы по работам"],
      suppliers: "реестр поставщиков",
    },
  },

  // Time-driven triggers managed by the Admin_* utilities.
  TRIGGERS: {
    PRELOAD_CACHE: {
      HANDLER: "DirectoryService_preloadCache",
      EVERY_HOURS: 1,
    },
  },
});

function Config_deepFreeze(value) {
  Object.keys(value).forEach(function (key) {
    if (value[key] && typeof value[key] === "object") {
      Config_deepFreeze(value[key]);
    }
  });
  return Object.freeze(value);
}
