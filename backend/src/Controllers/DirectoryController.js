/**
 * Controller for directory synchronization. Parameters and response shapes match the original Web App.
 */
function DirectoryController_getMonitorType(params) {
  return params.Monitor_Type || params.monitorType || params.localization;
}

function DirectoryController_getTimestamps(params) {
  const registry = DirectoryService_getTimestamps(DirectoryController_getMonitorType(params));
  // Column B is internal to mobile synchronization, not part of the Monitor API.
  return { ...registry, timestamps: registry.timestamps.map(({ mobileKey, ...entry }) => entry) };
}

function DirectoryController_getDirectoryData(params) {
  const directoryName = params.directory;
  if (!directoryName || directoryName === 'undefined') {
    return { status: 'error', message: 'Параметр "directory" не указан' };
  }
  return DirectoryService_getDirectoryData(directoryName, DirectoryController_getMonitorType(params));
}

function DirectoryController_getBatchData(params) {
  const directoriesParam = params.directories;
  if (!directoriesParam) {
    return { status: 'error', message: 'Параметр "directories" не указан' };
  }
  return DirectoryService_getBatchData(directoriesParam, DirectoryController_getMonitorType(params));
}

function DirectoryController_getChangedData(params) {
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
  return DirectoryService_getChangedData(knownTimestamps);
}
