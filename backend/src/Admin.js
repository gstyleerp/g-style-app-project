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
    .everyMinutes(triggerConfig.EVERY_MINUTES)
    .create();
  Logger.log('Trigger created: ' + triggerConfig.HANDLER + ', every ' + triggerConfig.EVERY_MINUTES + ' min.');
}

/** Deletes the cache refresh trigger. */
function Admin_deletePreloadCacheTrigger() {
  const deleted = Admin_deleteTriggersByHandler_(CONFIG.TRIGGERS.PRELOAD_CACHE.HANDLER);
  Logger.log('Triggers deleted: ' + deleted);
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

/** Check actual source ranges and schemas without writing to the cache or logging row values. */
function Admin_diagnoseDirectories() {
  const registry = DirectoryService_registry();
  for (const [id, entry] of Object.entries(registry)) {
    try {
      const result = entry.status === 'error' ? entry : DirectoryService_load(id, entry);
      Logger.log(id + ': ' + (result.status === 'success' ? result.data.length + ' rows' : result.message));
    } catch (error) {
      Logger.log(id + ': read failed (' + error.name + ')');
    }
  }
}

/** Compare cache and live settings without refreshing either. Never log employee tokens. */
function Admin_inspectDirectoryCache() {
  const { records } = DirectoryCacheService_read();
  const registry = DirectoryService_registry();
  for (const id of Object.keys(CONFIG.DIRECTORIES.SYNC.SCHEMAS)) {
    const record = records[id];
    const expected = registry[id]?.timestamp;
    const state = !record ? 'NOT CACHED' : record.timestamp === expected ? 'CURRENT' : 'STALE';
    Logger.log(id + ': ' + state + ' | cache: ' + (record?.timestamp ?? '-') +
      ' | registry: ' + (expected ?? '-') + ' | rows: ' + (record?.data.length ?? '-'));
  }
}
