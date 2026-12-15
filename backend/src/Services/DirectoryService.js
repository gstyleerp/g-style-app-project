/**
 * Directory synchronization: registry of timestamps, directory data and CacheService caching.
 * Response shapes ({ status: 'success' | 'error', ... }) are kept as in the original Web App.
 */

function DirectoryService_registryKey(filterMonitorType) {
  return CONFIG.DIRECTORIES.CACHE.REGISTRY_KEY_PREFIX +
    (filterMonitorType ? encodeURIComponent(filterMonitorType.toLowerCase().trim()) : 'ALL');
}

function DirectoryService_getTimestamps(filterMonitorType) {
  const cacheConfig = CONFIG.DIRECTORIES.CACHE;
  const cacheKey = DirectoryService_registryKey(filterMonitorType);
  const cache = CacheService.getScriptCache();
  const cachedData = cache.get(cacheKey);

  if (cachedData) {
    return JSON.parse(cachedData);
  }

  const data = DirectoryRepository_readRegistryRows();
  if (!data.length) {
    return { status: 'success', timestamps: [] };
  }

  let timestamps = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const dirName = (row && row[0]) ? row[0].toString().trim() : '';
    if (!dirName) continue;

    timestamps.push({
      directory: dirName,
      timestamp: (row && row[1]) ? row[1].toString().trim() : '',
      tableId: (row && row[2]) ? SheetUtils_cleanSpreadsheetId(row[2].toString().trim()) : '',
      range: (row && row[3]) ? row[3].toString().trim() : '',
      targetSheet: (row && row[4]) ? row[4].toString().trim() : '',
      startCell: (row && row[5]) ? row[5].toString().trim() : '',
      monitorType: (row && row[6]) ? row[6].toString().trim() : ''
    });
  }

  if (filterMonitorType) {
    const targetType = filterMonitorType.toLowerCase().trim();
    timestamps = timestamps.filter(item => DirectoryService_matchesMonitorType(item, targetType));
  }

  const result = { status: 'success', timestamps: timestamps };
  try {
    cache.put(cacheKey, JSON.stringify(result), cacheConfig.REGISTRY_TTL_SEC);
  } catch (e) {}

  return result;
}

/** Matches a normalized Monitor type against the assignments from the settings. */
function DirectoryService_matchesMonitorType(item, targetType) {
  if (!item.monitorType) return true;
  const allowedTypes = item.monitorType.split(/,|\n|;/).map(t => t.trim().toLowerCase());
  return allowedTypes.includes(targetType);
}

function DirectoryService_getDirectoryData(directoryName, monitorType) {
  const dirKey = directoryName.toLowerCase().trim();
  if (dirKey === CONFIG.SHEETS.EMPLOYEES.NAME.toLowerCase()) {
    return EmployeeDirectoryService_getData(monitorType);
  }

  const cacheConfig = CONFIG.DIRECTORIES.CACHE;
  const cache = CacheService.getScriptCache();

  const registry = DirectoryService_getTimestamps(null);
  const dirInfo = registry.timestamps.find(
    item => item.directory.toLowerCase().trim() === dirKey
  );

  if (!dirInfo) {
    return { status: 'error', message: `Справочник "${directoryName}" не найден` };
  }

  if (!dirInfo.range) {
    return { status: 'error', message: `Не указаны координаты для справочника "${directoryName}"` };
  }

  const timestampKey = cacheConfig.TIMESTAMP_KEY_PREFIX + encodeURIComponent(dirKey);
  const dataKey = cacheConfig.DATA_KEY_PREFIX + encodeURIComponent(dirKey);
  const cachedTs = cache.get(timestampKey);
  const cachedDataStr = cache.get(dataKey);

  if (cachedTs === dirInfo.timestamp && cachedDataStr) {
    return JSON.parse(cachedDataStr);
  }

  const values = DirectoryRepository_readRange(dirInfo.tableId, dirInfo.range);

  const result = {
    status: 'success',
    directory: dirInfo.directory,
    timestamp: dirInfo.timestamp,
    range: dirInfo.range,
    targetSheet: dirInfo.targetSheet,
    startCell: dirInfo.startCell,
    monitorType: dirInfo.monitorType,
    data: values
  };

  try {
    const dataStr = JSON.stringify(result);
    if (dataStr.length < cacheConfig.MAX_PAYLOAD_LENGTH) {
      cache.put(timestampKey, dirInfo.timestamp, cacheConfig.DATA_TTL_SEC);
      cache.put(dataKey, dataStr, cacheConfig.DATA_TTL_SEC);
    }
  } catch (e) {}

  return result;
}

function DirectoryService_getBatchData(directoriesParam, monitorType) {
  let dirList = [];
  try {
    if (directoriesParam.startsWith('[')) {
      dirList = JSON.parse(directoriesParam);
    } else if (directoriesParam.includes('|')) {
      dirList = directoriesParam.split('|');
    } else {
      dirList = directoriesParam.split(',');
    }
  } catch (e) {
    dirList = directoriesParam.split('|');
  }

  dirList = dirList.map(d => d.trim()).filter(Boolean);
  const batchResults = {};

  for (let i = 0; i < dirList.length; i++) {
    const dirName = dirList[i];
    batchResults[dirName] = DirectoryService_getDirectoryData(dirName, monitorType);
  }

  return { status: 'success', items: batchResults };
}

/**
 * Returns data of the directories whose registry timestamp differs from the one known by the client
 * (directories missing in knownTimestamps count as changed). An empty `items` object means nothing changed.
 * @param {Object<string, string>} knownTimestamps Directory name -> timestamp stored by the client.
 */
function DirectoryService_getChangedData(knownTimestamps, monitorType) {
  const known = knownTimestamps || {};
  const registry = DirectoryService_getTimestamps(monitorType);
  const items = {};

  registry.timestamps.forEach(item => {
    const knownTimestamp = known[item.directory];
    if (knownTimestamp !== undefined && String(knownTimestamp).trim() === item.timestamp) return;
    items[item.directory] = DirectoryService_getDirectoryData(item.directory, monitorType);
  });

  return { status: 'success', items: items };
}

/**
 * Time-driven trigger handler: reads every directory so that CacheService
 * (entries live at most 6 hours) always holds fresh data.
 */
function DirectoryService_preloadCache() {
  const registry = DirectoryService_getTimestamps(null);
  if (!registry || !registry.timestamps) return;

  registry.timestamps.forEach(item => {
    if (item.directory) {
      DirectoryService_getDirectoryData(item.directory);
    }
  });
  Logger.log('Кэш всех справочников успешно прогрет.');
}

/** Адресная инвалидация ALL и типов Мониторов из действующих настроек справочников. */
function DirectoryService_invalidateRegistry(ss, counts) {
  const rows = DirectoryRepository_readRegistryRows(ss);
  const directories = CONFIG.REGISTRATION.DIRECTORY_NAMES;
  const names = new Set(counts.NM ? directories.materials : []);
  if (counts.RP) names.add(directories.suppliers);
  const keys = new Set([DirectoryService_registryKey()]);
  rows.forEach(function(row) {
    if (!names.has(String(row[0]).trim().toLowerCase())) return;
    const types = row[6] || '';
    if (!types) {
      // Справочник без фильтра доступен всем известным типам Мониторов.
      rows.forEach(function(r) {
        String(r[6] || '').split(/,|\n|;/).filter(Boolean).forEach(addType);
      });
    } else String(types).split(/,|\n|;/).filter(Boolean).forEach(addType);
  });
  function addType(type) { keys.add(DirectoryService_registryKey(type)); }
  CacheService.getScriptCache().removeAll(Array.from(keys));
}
