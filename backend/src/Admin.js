/**
 * Utilities for manual runs from the Apps Script editor (select the function and press Run).
 * These functions are NOT registered in the Router and are not reachable through the Web App.
 * Put new manual/maintenance functions here as Admin_*.
 */

/**
 * Creates a repeating trigger that refreshes the directory cache in CacheService
 * (entries live at most 6 hours). Replaces an existing trigger for the same handler.
 */
function Admin_createPreloadCacheTrigger() {
  const triggerConfig = CONFIG.TRIGGERS.PRELOAD_CACHE;
  Admin_deleteTriggersByHandler_(triggerConfig.HANDLER);
  ScriptApp.newTrigger(triggerConfig.HANDLER)
    .timeBased()
    .everyHours(triggerConfig.EVERY_HOURS)
    .create();
  Logger.log('Trigger created: ' + triggerConfig.HANDLER + ', every ' + triggerConfig.EVERY_HOURS + ' h.');
}

/** Deletes the cache refresh trigger. */
function Admin_deletePreloadCacheTrigger() {
  const deleted = Admin_deleteTriggersByHandler_(CONFIG.TRIGGERS.PRELOAD_CACHE.HANDLER);
  Logger.log('Triggers deleted: ' + deleted);
}

/**
 * Checks every directory of the registry without touching the cache: logs its table ID, range,
 * whether the source table can be opened and whether the range can be read. Use it to find the
 * registry row behind errors such as "Range not found".
 */
function Admin_diagnoseDirectories() {
  const centralId = CONFIG.SPREADSHEET.ID;
  const registry = DirectoryService_getTimestamps(null);
  Logger.log('Central spreadsheet: ' + centralId + ' | directories: ' + registry.timestamps.length);

  registry.timestamps.forEach(function (item) {
    const problems = [];
    let tableName = 'central';
    let spreadsheet = null;

    if (item.directory.toLowerCase().trim() === CONFIG.SHEETS.EMPLOYEES.NAME.toLowerCase()) {
      // The employee directory is built from the coordinate arrays sheet, not from the registry range.
      const central = SpreadsheetApp.openById(centralId);
      [CONFIG.SHEETS.EMPLOYEES.NAME, CONFIG.SHEETS.EMPLOYEE_MONITOR_ARRAYS.NAME].forEach(function (name) {
        if (!central.getSheetByName(name)) problems.push('sheet "' + name + '" not found');
      });
      Logger.log((problems.length ? '[PROBLEM] ' : '[OK] ') + item.directory +
        ' | employee directory (range from the arrays sheet)' +
        (problems.length ? ' | ' + problems.join('; ') : ''));
      return;
    }

    if (!item.range) {
      problems.push('range is empty');
    } else {
      const sourceId = item.tableId || centralId;
      try {
        spreadsheet = SpreadsheetApp.openById(sourceId);
        tableName = spreadsheet.getName();
      } catch (error) {
        problems.push('cannot open table ' + sourceId + ': ' + error.message);
      }

      if (spreadsheet) {
        try {
          spreadsheet.getRange(item.range).getDisplayValues();
        } catch (error) {
          problems.push('cannot read range in "' + tableName + '": ' + error.message);
        }
      }
    }

    Logger.log((problems.length ? '[PROBLEM] ' : '[OK] ') + item.directory +
      ' | table: ' + (item.tableId || '(central)') + ' | range: ' + item.range +
      (problems.length ? ' | ' + problems.join('; ') : ''));
  });
}

function Admin_deleteTriggersByHandler_(handlerName) {
  const triggers = ScriptApp.getProjectTriggers().filter(function (trigger) {
    return trigger.getHandlerFunction() === handlerName;
  });
  triggers.forEach(function (trigger) {
    ScriptApp.deleteTrigger(trigger);
  });
  return triggers.length;
}

/**
 * Logs what is currently stored in CacheService for the directories: registry, directory data
 * and employee directories. CacheService cannot list keys, so they are rebuilt from the registry.
 * Read-only: does not write or clear the cache.
 */
function Admin_inspectDirectoryCache() {
  const cacheConfig = CONFIG.DIRECTORIES.CACHE;
  const employeesName = CONFIG.SHEETS.EMPLOYEES.NAME.toLowerCase();
  const registry = DirectoryService_getTimestamps(null);
  const cache = CacheService.getScriptCache();

  // key -> { label, expectedTimestamp }
  const entries = {};
  const addEntry = function (key, label, expectedTimestamp) {
    entries[key] = { label: label, expectedTimestamp: expectedTimestamp };
  };
  const encode = function (value) {
    return encodeURIComponent(value.toLowerCase().trim());
  };

  addEntry(cacheConfig.REGISTRY_KEY_PREFIX + 'ALL', 'registry (all types)');
  registry.timestamps.forEach(function (item) {
    const dirKey = item.directory.toLowerCase().trim();
    const monitorTypes = item.monitorType
      ? item.monitorType.split(/,|\n|;/).map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean)
      : [];

    monitorTypes.forEach(function (type) {
      addEntry(cacheConfig.REGISTRY_KEY_PREFIX + encodeURIComponent(type), 'registry (type: ' + type + ')');
    });

    if (dirKey === employeesName) {
      monitorTypes.forEach(function (type) {
        addEntry(
          cacheConfig.EMPLOYEE_KEY_PREFIX + encodeURIComponent(type),
          'employees "' + item.directory + '" (type: ' + type + ')',
          item.timestamp
        );
      });
    } else {
      addEntry(cacheConfig.TIMESTAMP_KEY_PREFIX + encode(item.directory), 'timestamp of "' + item.directory + '"');
      addEntry(cacheConfig.DATA_KEY_PREFIX + encode(item.directory), 'directory "' + item.directory + '"', item.timestamp);
    }
  });

  const keys = Object.keys(entries);
  const cached = cache.getAll(keys);
  let found = 0;
  let stale = 0;

  Logger.log('Directory cache: ' + keys.length + ' keys checked, ' + registry.timestamps.length + ' directories in registry.');
  keys.forEach(function (key) {
    const entry = entries[key];
    const value = cached[key];
    if (value === undefined || value === null) {
      Logger.log('[NOT CACHED] ' + entry.label + ' | ' + key);
      return;
    }
    found++;
    const description = Admin_describeCacheEntry_(value, entry.expectedTimestamp);
    if (description.stale) stale++;
    Logger.log('[CACHED] ' + entry.label + ' | ' + key + ' | ' + description.text);
  });
  Logger.log('Summary: cached ' + found + ', not cached ' + (keys.length - found) + ', stale ' + stale + '.');
}

/** Describes one cached value: size, freshness against the registry timestamp and a short preview. */
function Admin_describeCacheEntry_(value, expectedTimestamp) {
  const size = value.length + ' chars';
  let parsed = null;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    // Plain strings (timestamp keys) are not JSON.
  }

  if (parsed === null || typeof parsed !== 'object') {
    return { stale: false, text: size + ' | value: ' + value };
  }

  let freshness = '';
  let stale = false;
  if (expectedTimestamp !== undefined) {
    stale = parsed.timestamp !== expectedTimestamp;
    freshness = ' | ' + (stale ? 'STALE (cache: ' + parsed.timestamp + ', registry: ' + expectedTimestamp + ')'
      : 'actual (timestamp: ' + parsed.timestamp + ')');
  }

  let details = '';
  if (Array.isArray(parsed.timestamps)) {
    details = ' | directories: ' + parsed.timestamps.length;
  } else if (Array.isArray(parsed.data)) {
    const cols = parsed.data.length && parsed.data[0] ? parsed.data[0].length : 0;
    details = ' | rows x cols: ' + parsed.data.length + ' x ' + cols +
      ' | preview: ' + JSON.stringify(parsed.data.slice(0, 3));
  }

  return { stale: stale, text: size + freshness + details };
}
