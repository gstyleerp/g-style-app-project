/** Read live settings once per refresh. Column B selects both the API key and schema. */
function DirectoryService_registry() {
  const { MONITOR_TYPE, SCHEMAS } = CONFIG.DIRECTORIES.SYNC;
  const spreadsheet = DirectoryRepository_getSpreadsheet();
  const rows = DirectoryRepository_readRegistryRows(spreadsheet);
  const registry = {};
  let zone;
  const getZone = () => zone || (zone = spreadsheet.getSpreadsheetTimeZone());
  for (const row of rows) {
    const [directory, id, label, tableId, range, targetSheet, startCell, monitorType] =
      row.map(value => String(value ?? '').trim());
    if (!directory || !Object.prototype.hasOwnProperty.call(SCHEMAS, id)) continue;
    if (monitorType && !monitorType.toLowerCase().split(/[,;\n]/).some(type => type.trim() === MONITOR_TYPE.toLowerCase())) continue;
    if (registry[id]) {
      registry[id] = { status: 'error', message: 'Повторяющийся ключ справочника: ' + id };
      continue;
    }
    try {
      const timestamp = DirectoryNormalizerService_timestamp(label, getZone);
      registry[id] = {
        directory, timestamp, tableId: SheetUtils_cleanSpreadsheetId(tableId),
        range, targetSheet, startCell, monitorType
      };
    } catch (error) {
      registry[id] = { status: 'error', message: 'Некорректная метка timestamp справочника «' + directory + '».' };
    }
  }
  return registry;
}

/** Log the start too: slow Sheets calls may outlive the Apps Script execution. */
function DirectoryService_measure(label, work) {
  const started = Date.now();
  console.info(label + ' start');
  try {
    return work();
  } finally {
    console.info(label + ': ' + (Date.now() - started) + ' ms');
  }
}

function DirectoryService_load(id, entry) {
  const schema = CONFIG.DIRECTORIES.SYNC.SCHEMAS[id];
  let source;
  if (id === 'directoryEmployees') {
    source = EmployeeDirectoryService_getData(entry, schema.DATA_START_ROW);
  } else {
    if (!entry.range) return { status: 'error', message: 'Не указан диапазон: ' + entry.directory };
    const { directory, tableId, targetSheet, startCell, monitorType } = entry;
    const range = schema.FIXED_RANGE
      ? entry.range.slice(0, entry.range.lastIndexOf('!') + 1) + schema.FIXED_RANGE
      : entry.range;
    const data = DirectoryService_measure(id + ' read', () => DirectoryRepository_readRange(tableId, range));
    source = { status: 'success', directory, range, targetSheet, startCell, monitorType, data };
  }
  return DirectoryService_measure(id + ' map', () =>
    DirectoryMapperService_mapSource(source, schema, entry.timestamp));
}

function DirectoryService_isCurrent(snapshot, known) {
  return snapshot?.active?.length && snapshot.active.every(id =>
    snapshot.records[id] && snapshot.records[id].timestamp === known[id]);
}

function DirectoryService_syncDirectories(known = {}) {
  // The common case needs neither a lock nor any spreadsheet calls.
  if (Object.keys(known).length && DirectoryService_isCurrent(DirectoryCacheService_read(known), known)) {
    return { status: 'success', items: {} };
  }
  return DirectoryService_refresh(known);
}

/** Serve the last published generation during a refresh, without opening Sheets. */
function DirectoryService_cachedResponse(snapshot, known) {
  if (!snapshot.active?.length) return null;
  const items = {};
  for (const id of snapshot.active) {
    const record = snapshot.records[id];
    if (!record) return null;
    if (known[id] !== record.timestamp) items[id] = { ...record, _source: 'cache' };
  }
  return { status: 'success', items };
}

/** Elect one writer without queueing GETs or overlapping minute triggers. */
function DirectoryService_refresh(known) {
  const lock = LockService.getScriptLock();
  const writer = lock.tryLock(0);
  if (!writer && !known) {
    console.info('Directory refresh skipped: another writer is active');
    return;
  }
  try {
    const snapshot = known ? DirectoryCacheService_read() :
      DirectoryService_measure('Directory cache read', () => DirectoryCacheService_read());
    if (known && DirectoryService_isCurrent(snapshot, known)) return { status: 'success', items: {} };
    if (!writer) {
      const response = DirectoryService_cachedResponse(snapshot, known);
      if (response) return response;
    }
    return DirectoryService_refreshFromSheets(snapshot, known, writer);
  } finally {
    if (writer) lock.releaseLock();
  }
}

function DirectoryService_refreshFromSheets(snapshot, known, writer) {
  const items = {};
  let registry;
  try {
    registry = DirectoryService_measure('Directory registry', DirectoryService_registry);
  } catch (error) {
    const fallback = known && DirectoryService_cachedResponse(snapshot, known);
    if (fallback) return fallback;
    throw error;
  }
  const active = Object.keys(registry);
  if (writer) {
    for (const id of Object.keys(snapshot.cacheKeys)) {
      if (!registry[id]) DirectoryCacheService_remove(snapshot, id);
    }
    if (JSON.stringify(active) !== JSON.stringify(snapshot.active)) DirectoryCacheService_setActive(active);
  }
  for (const id of active) {
    const cached = snapshot.records[id];
    if (known && cached && known[id] === cached.timestamp) continue;
    const entry = registry[id];
    if (cached && (!writer || entry.timestamp === cached.timestamp)) {
      if (known) items[id] = { ...cached, _source: 'cache' };
      else console.info(id + ': unchanged');
      continue;
    }
    const result = DirectoryService_measure(id + ' refresh', () => {
      if (entry.status === 'error') return entry;
      let loaded;
      try {
        loaded = DirectoryService_load(id, entry);
      } catch (error) {
        return { status: 'error', message: 'Не удалось прочитать справочник «' + entry.directory + '».' };
      }
      if (writer && loaded.status === 'success') {
        if (loaded.timestamp) {
          DirectoryService_measure(id + ' cache write', () => DirectoryCacheService_write(snapshot, id, loaded));
        } else {
          DirectoryCacheService_remove(snapshot, id);
        }
      }
      return loaded;
    });
    if (result.status === 'error') console.warn('Directory refresh failed: ' + id);
    if (known) {
      items[id] = result.status === 'error' && cached
        ? { ...cached, _source: 'cache' }
        : { ...result, _source: 'sheet' };
    }
  }
  return { status: 'success', items };
}

function DirectoryService_preloadCache() {
  DirectoryService_measure('Directory preload', () => DirectoryService_refresh(null));
}
