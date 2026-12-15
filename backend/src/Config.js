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
    ID: '1AiYKw3oHTyPE_J6SzPjfJhzZd2FF3KJ_Yac0oi-nS84'
  },

  API: {
    // GET requests without an action are served by this legacy directory action.
    DEFAULT_GET_ACTION: 'getTimestamps'
  },

  // Logical tables (worksheets of the central spreadsheet).
  SHEETS: {
    DIRECTORY_SETTINGS: {
      NAME: 'НАСТРОЙКИ для ОБНОВЛЕНИЯ СПРАВОЧНИКОВ',
      // Registry of directories: directory, timestamp, table ID, range, target sheet, start cell, monitor type.
      REGISTRY_START_CELL: 'A4',
      REGISTRY_COLUMN_COUNT: 7
    },
    EMPLOYEES: {
      NAME: 'СОТРУДНИКИ',
      HEADER_ROW: 4,
      START_ROW: 4
    },
    EMPLOYEE_MONITOR_ARRAYS: {
      NAME: 'Справочник: СОТРУДНИКИ для Мониторов',
      START_ROW: 3,
      MONITOR_COL: 1,
      ARRAY_COL: 2
    }
  },

  // Directory synchronization server (CacheService). TTLs are in seconds.
  DIRECTORIES: {
    CACHE: {
      REGISTRY_KEY_PREFIX: 'REGISTRY_V23_',
      TIMESTAMP_KEY_PREFIX: 'TS_V23_',
      DATA_KEY_PREFIX: 'DATA_V23_',
      EMPLOYEE_KEY_PREFIX: 'DATA_V23_EMPLOYEE_MONITOR_',
      REGISTRY_TTL_SEC: 60,
      DATA_TTL_SEC: 21600,
      MAX_PAYLOAD_LENGTH: 100000
    }
  },

  // Employee directory for Monitors: format of the coordinate arrays.
  EMPLOYEE_DIRECTORY: {
    STATUS_KEY: 'Статус',
    FILTER_KEY: 'Работает',
    RANGE_SEPARATOR: '\\',
    FILTER_SEPARATOR: ';',
    FILTER_LABEL: 'фильтр'
  },

  // Time-driven triggers managed by the Admin_* utilities.
  TRIGGERS: {
    PRELOAD_CACHE: {
      HANDLER: 'DirectoryService_preloadCache',
      EVERY_HOURS: 1
    }
  }
});

function Config_deepFreeze(value) {
  Object.keys(value).forEach(function (key) {
    if (value[key] && typeof value[key] === 'object') {
      Config_deepFreeze(value[key]);
    }
  });
  return Object.freeze(value);
}
