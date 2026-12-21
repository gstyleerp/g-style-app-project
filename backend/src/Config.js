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
    // GET requests without an action are served by this directory action.
    DEFAULT_GET_ACTION: "getTimestamps",
  },

  // Logical tables (worksheets of the central spreadsheet).
  SHEETS: {
    DIRECTORY_SETTINGS: {
      NAME: "НАСТРОЙКИ для ОБНОВЛЕНИЯ СПРАВОЧНИКОВ",
      // Registry of directories: directory, mobile key, timestamp, table ID, range, target sheet, start cell, monitor type.
      REGISTRY_START_CELL: "A4",
      REGISTRY_COLUMN_COUNT: 8,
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
      PREFIX: "SYNC_V1_",
      TTL_SEC: 21600,
      CHUNK_BYTES: 96000,
      MAX_PARTS: 999,
    },

    // DATA_START_ROW — номер первой строки данных на листе (с 1).
    // Порядок FIELDS соответствует колонкам исходной выгрузки.
    SYNC: {
      MONITOR_TYPE: "МОБИЛЬНЫЙ",
      SCHEMAS: {
        directoryEmployees: {
          DATA_START_ROW: 6,
          FIELDS: [
            { key: "employee", type: "string" },
            { key: "gmail", type: "string" },
            { key: "accessEnabled", type: "boolean" },
            { key: "accessToken", type: "string" },
            { key: "showWorkVolume", type: "boolean" },
            { key: "materialWriteOff", type: "boolean" },
            { key: "historyDays", type: "integer" },
            { key: "status", type: "string" },
            { key: "bufferLimitsEnabled", type: "boolean" },
            { key: "bufferLimit", type: "decimal" },
            { key: "bufferAccumulated", type: "decimal" },
          ],
        },
        directoryMaterials: {
          DATA_START_ROW: 5,
          FIELDS: [
            { key: "ServiceGroup", type: "string" },
            { key: "materialName", type: "string" },
            { key: "TMCType", type: "string" },
            { key: "writeOffType", type: "string" },
            { key: "minStockLimit", type: "decimal" },
            { key: "maxStockLimit", type: "decimal" },
            { key: "soundproofingRetail", type: "decimal" },
            { key: "useBuffer", type: "boolean" },
          ],
        },
        directorySkillsMatrix: {
          DATA_START_ROW: 5,
          FIELDS: [
            { key: "masterWriteOff", type: "boolean" },
            { key: "defectEnabled", type: "boolean" },
            { key: "ServiceGroup", type: "string" },
            { key: "Services", type: "string" },
            { key: "employee", type: "string" },
            { key: "skillPercent", type: "percent" },
            { key: "carWasherSalary", type: "decimal" },
            { key: "carWashMaterialsCost", type: "decimal" },
            { key: "plannedCarWashMargin", type: "percent" },
          ],
        },
        directoryCarModels: {
          DATA_START_ROW: 4,
          FIELDS: [
            { key: "carBrandModel", type: "string" },
          ],
        },
        directoryVin: {
          DATA_START_ROW: 4,
          FIELDS: [
            { key: "plateNumber", type: "mixed" },
            { key: "vin", type: "string" },
            { key: "carBrandModel", type: "string" },
          ],
        },
        directoryCarWash: {
          FIXED_RANGE: "G2:I11",
          DATA_START_ROW: 4,
          COLUMN_INDEXES: [0, 2], // G:H объединены, лимит находится в I.
          FIELDS: [
            { key: "carWashRequiredService", type: "string" },
            { key: "orderLimit", type: "integer" },
          ],
        },
        directoryOpenOrders: {
          DATA_START_ROW: 4,
          FIELDS: [
            { key: "orderNumber", type: "integer" },
            { key: "plateNumber", type: "mixed" },
            { key: "vin", type: "string" },
            { key: "carWashRequiredService", type: "string" },
          ],
        },
        directoryStock: {
          DATA_START_ROW: 6,
          FIELDS: [
            { key: "receiptDate", type: "date" },
            { key: "lastRecordId", type: "mixed" },
            { key: "materialName", type: "string" },
            { key: "supplier", type: "string" },
            { key: "NR", type: "integer" },
            { key: "purchasedQty", type: "decimal" },
            { key: "purchasedCost", type: "decimal" },
            { key: "price", type: "decimal" },
            { key: "comment", type: "string" },
            { key: "writtenOffQty", type: "decimal" },
            { key: "writtenOffCost", type: "decimal" },
            { key: "stockQty", type: "decimal" },
            { key: "stockCost", type: "decimal" },
            { key: "storageZone", type: "string" },
            { key: "master", type: "string" },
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

  // Time-driven triggers managed by the Admin_* utilities.
  TRIGGERS: {
    PRELOAD_CACHE: {
      HANDLER: "DirectoryService_preloadCache",
      EVERY_MINUTES: 1,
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
