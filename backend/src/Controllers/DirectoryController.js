function DirectoryController_getTimestamps(snapshot) {
  const timestamps = {};
  for (const id of Object.keys(CONFIG.DIRECTORIES.SYNC.SCHEMAS)) {
    timestamps[id] = snapshot.records[id]?.timestamp ?? null;
  }
  return { timestamps };
}

function DirectoryController_parseTimestamps(timestamps = {}) {
  if (!timestamps || typeof timestamps !== 'object' || Array.isArray(timestamps) ||
      Object.values(timestamps).some(value => value !== null && typeof value !== 'string')) {
    throw new ApiError(CONFIG.ERRORS.INVALID_TIMESTAMPS);
  }
  return timestamps;
}

function DirectoryController_syncDirectories(context, known, user) {
  const items = DirectoryService_syncDirectories(context, known);
  const employees = items.directoryEmployees;
  if (employees?.data) {
    items.directoryEmployees = { ...employees, data: employees.data.map(AuthService_publicEmployee) };
  }
  return { user, items };
}
