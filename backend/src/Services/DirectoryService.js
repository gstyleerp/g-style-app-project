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
      registry[id] = { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.DUPLICATE_KEY(id) };
      continue;
    }
    try {
      const timestamp = DirectoryNormalizerService_timestamp(label, getZone);
      registry[id] = {
        directory, timestamp, tableId: SheetUtils_cleanSpreadsheetId(tableId),
        range, targetSheet, startCell, monitorType
      };
    } catch (error) {
      registry[id] = { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.INVALID_TIMESTAMP(directory) };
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
    if (!entry.range) return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.MISSING_RANGE(entry.directory) };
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

/** A request shares one consistent snapshot; recheck cache misses under the writer lock. */
function DirectoryService_withSnapshot(known, employeesOnly, work) {
  if (!known || Object.keys(known).length) {
    const snapshot = DirectoryCacheService_read(known, employeesOnly);
    if (known ? DirectoryService_isCurrent(snapshot, known) : snapshot.records.directoryEmployees) {
      return work({ snapshot, writer: false });
    }
  }
  const lock = LockService.getScriptLock();
  const writer = lock.tryLock(0);
  try {
    return work({ snapshot: DirectoryCacheService_read(undefined, employeesOnly), writer });
  } finally {
    if (writer) lock.releaseLock();
  }
}

/** No registry means the whole response can come from the published generation. */
function DirectoryService_prepare(context, known, requireRegistry = false) {
  const { snapshot, writer } = context;
  const complete = snapshot.active?.length && snapshot.active.every(id => snapshot.records[id]);
  if (!requireRegistry && known && complete && (!writer || DirectoryService_isCurrent(snapshot, known))) return;
  try {
    context.registry = DirectoryService_measure('Directory registry', DirectoryService_registry);
  } catch (error) {
    if (requireRegistry || !known || !complete) throw error;
  }
}

function DirectoryService_loadAndCache(context, id) {
  const { registry, snapshot, writer } = context;
  const entry = registry[id];
  const result = DirectoryService_measure(id + ' refresh', () => {
    if (entry.status === 'error') return entry;
    let loaded;
    try {
      loaded = DirectoryService_load(id, entry);
    } catch (error) {
      return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.READ_FAILED(entry.directory) };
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
  return result;
}

function DirectoryService_syncDirectories(context, known) {
  const { snapshot, registry, writer, employees } = context;
  const items = {};
  const active = registry ? Object.keys(registry) : snapshot.active;
  if (writer && registry) {
    for (const id of Object.keys(snapshot.cacheKeys)) {
      if (!registry[id]) DirectoryCacheService_remove(snapshot, id);
    }
    if (JSON.stringify(active) !== JSON.stringify(snapshot.active)) DirectoryCacheService_setActive(active);
  }
  for (const id of active) {
    // Authentication may already have loaded this directory, even with no timestamp.
    if (id === 'directoryEmployees' && employees) {
      items[id] = { ...employees, _source: 'sheet' };
      continue;
    }
    const cached = snapshot.records[id];
    if (known && cached && known[id] === cached.timestamp) continue;
    if (cached && (!registry || !writer || registry[id].timestamp === cached.timestamp)) {
      if (known) items[id] = { ...cached, _source: 'cache' };
      else console.info(id + ': unchanged');
      continue;
    }
    const result = DirectoryService_loadAndCache(context, id);
    if (known) {
      items[id] = result.status === 'error' && cached
        ? { ...cached, _source: 'cache' }
        : { ...result, _source: 'sheet' };
    }
  }
  return items;
}

function DirectoryService_preloadCache() {
  DirectoryService_measure('Directory preload', () => {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(0)) {
      console.info('Directory refresh skipped: another writer is active');
      return;
    }
    try {
      const snapshot = DirectoryService_measure('Directory cache read', () => DirectoryCacheService_read());
      const context = { snapshot, writer: true };
      DirectoryService_prepare(context, null);
      DirectoryService_syncDirectories(context, null);
    } finally {
      lock.releaseLock();
    }
  });
}
