function DirectoryController_getTimestamps() {
  const snapshot = DirectoryCacheService_read();
  const timestamps = {};
  for (const id of Object.keys(CONFIG.DIRECTORIES.SYNC.SCHEMAS)) {
    timestamps[id] = snapshot.records[id]?.timestamp ?? null;
  }
  return { status: 'success', timestamps };
}

function DirectoryController_syncDirectories(params) {
  let knownTimestamps = {};
  if (params.timestamps) {
    try {
      knownTimestamps = JSON.parse(params.timestamps);
    } catch (e) {
      knownTimestamps = null;
    }
    if (!knownTimestamps || typeof knownTimestamps !== 'object' || Array.isArray(knownTimestamps)) {
      return { status: 'error', message: 'Параметр "timestamps" должен быть JSON-объектом {"справочник": "метка"}' };
    }
  }
  return DirectoryService_syncDirectories(knownTimestamps);
}
