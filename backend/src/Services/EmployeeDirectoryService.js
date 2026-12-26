/** Flat view of the employee settings from CONFIG. */
function EmployeeDirectoryService_getConfig() {
  const employees = CONFIG.SHEETS.EMPLOYEES;
  const arrays = CONFIG.SHEETS.EMPLOYEE_MONITOR_ARRAYS;
  const format = CONFIG.EMPLOYEE_DIRECTORY;
  return {
    SOURCE_SHEET: employees.NAME,
    HEADER_ROW: employees.HEADER_ROW,
    SOURCE_START_ROW: employees.START_ROW,
    TARGET_SHEET: arrays.NAME,
    TARGET_START_ROW: arrays.START_ROW,
    TARGET_MONITOR_COL: arrays.MONITOR_COL,
    TARGET_ARRAY_COL: arrays.ARRAY_COL,
    STATUS_KEY: format.STATUS_KEY,
    FILTER_KEY: format.FILTER_KEY,
    RANGE_SEPARATOR: format.RANGE_SEPARATOR,
    FILTER_SEPARATOR: format.FILTER_SEPARATOR,
    FILTER_LABEL: format.FILTER_LABEL
  };
}

/** Read only the assigned columns. The directory cache is shared with all other sources. */
function EmployeeDirectoryService_getData(entry, dataStartRow) {
  const config = EmployeeDirectoryService_getConfig();
  const directory = config.SOURCE_SHEET;
  const monitorType = CONFIG.DIRECTORIES.SYNC.MONITOR_TYPE.toLowerCase();
  if (!entry.monitorType) {
    return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.EMPLOYEES_NOT_ASSIGNED };
  }
  try {
    const spreadsheetId = CONFIG.SPREADSHEET.ID;
    const monitorColumn = config.TARGET_MONITOR_COL;
    const arrayColumn = config.TARGET_ARRAY_COL;
    const firstColumn = Math.min(monitorColumn, arrayColumn);
    const monitorOffset = monitorColumn - firstColumn;
    const arrayOffset = arrayColumn - firstColumn;
    const sourcePrefix = SheetUtils_sheetPrefix(directory);
    const settingsRange = SheetUtils_sheetPrefix(config.TARGET_SHEET) +
      SheetUtils_columnToLetter(firstColumn) + config.TARGET_START_ROW + ':' +
      SheetUtils_columnToLetter(Math.max(monitorColumn, arrayColumn));
    const [settings, sourceHeaders] = DirectoryService_measure('directoryEmployees settings and headers', () =>
      DirectoryRepository_batchGetValues(spreadsheetId, [
        settingsRange,
        sourcePrefix + config.HEADER_ROW + ':' + config.HEADER_ROW
      ]));
    const descriptors = settings.filter(row => String(row[monitorOffset] ?? '').trim().toLowerCase() === monitorType);
    if (descriptors.length !== 1) {
      return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.DESCRIPTOR_COUNT };
    }
    const descriptor = String(descriptors[0][arrayOffset] ?? '').trim();
    if (!descriptor) {
      return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.MISSING_DESCRIPTOR };
    }

    const headers = sourceHeaders[0] || [];
    const plan = EmployeeDirectoryService_parseDescriptor(descriptor, headers, config);
    const selectedHeaders = plan.columns.map(column => String(headers[column - 1] ?? ''));

    // The old layout with a job title also had 12 columns, but shifted the status.
    const fields = CONFIG.DIRECTORIES.SYNC.SCHEMAS.directoryEmployees.FIELDS;
    if (plan.columns.length === fields.length &&
        plan.columns[fields.findIndex(field => field.key === 'status')] !== plan.statusColumn) {
      throw new Error(CONFIG.ERRORS.DIRECTORIES.INVALID_STATUS_COLUMN(config.STATUS_KEY));
    }

    // Reading starts at the first array row so that ranges also work on a sheet
    // that has headers only. Headers are dropped during filtering.
    const addresses = plan.ranges.map(range =>
      sourcePrefix + SheetUtils_columnToLetter(range.start) + config.SOURCE_START_ROW + ':' +
      SheetUtils_columnToLetter(range.end)
    );
    let statusBlock = plan.ranges.findIndex(range => range.start <= plan.statusColumn && plan.statusColumn <= range.end);
    let statusOffset = 0;
    if (statusBlock === -1) {
      statusBlock = addresses.length;
      const statusLetter = SheetUtils_columnToLetter(plan.statusColumn);
      addresses.push(sourcePrefix + statusLetter + config.SOURCE_START_ROW + ':' + statusLetter);
    } else {
      statusOffset = plan.statusColumn - plan.ranges[statusBlock].start;
    }
    const blocks = DirectoryService_measure('directoryEmployees data', () =>
      DirectoryRepository_batchGetValues(spreadsheetId, addresses));
    // Compare the header from the second read: if columns shifted between requests,
    // the response over already verified addresses could take another column's fields.
    const dataHeaders = blocks.map(block => block[0] || []);
    const headersMatch = plan.ranges.every((range, index) => {
      const expected = headers.slice(range.start - 1, range.end);
      return expected.every((header, offset) => (dataHeaders[index][offset] ?? '') === (header ?? ''));
    });
    if (!headersMatch || dataHeaders[statusBlock][statusOffset] !== headers[plan.statusColumn - 1]) {
      throw new Error(CONFIG.ERRORS.DIRECTORIES.HEADERS_CHANGED);
    }

    const result = {
      status: 'success',
      directory: entry.directory,
      timestamp: entry.timestamp,
      range: descriptor,
      targetSheet: entry.targetSheet,
      startCell: entry.startCell,
      monitorType: entry.monitorType,
      headers: selectedHeaders,
      data: []
    };
    // Preserve sheet row numbers for mobile validation errors after filtering employees.
    result.sourceRows = [];
    const statusRows = blocks[statusBlock];
    for (let rowIndex = dataStartRow - config.SOURCE_START_ROW; rowIndex < statusRows.length; rowIndex++) {
      if (statusRows[rowIndex]?.[statusOffset] !== config.FILTER_KEY) continue;

      const selected = [];
      plan.ranges.forEach((range, index) => {
        const values = blocks[index][rowIndex] || [];
        for (let offset = 0; offset <= range.end - range.start; offset++) {
          const value = values[offset];
          selected.push(typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value ?? ''));
        }
      });
      result.data.push(selected);
      result.sourceRows.push(config.SOURCE_START_ROW + rowIndex);
    }

    return result;
  } catch (error) {
    return { status: 'error', message: CONFIG.ERRORS.DIRECTORIES.BUILD_FAILED(directory, error.message) };
  }
}

/**
 * Validates the coordinate array and turns it into a selection plan.
 * @param {string} descriptor Text of ranges and the filter condition.
 * @param {string[]} headers Current header row of the source sheet.
 * @param {Object} config Flat employee directory settings.
 * @returns {Object} Ranges, column order and the filter column number.
 */
function EmployeeDirectoryService_parseDescriptor(descriptor, headers, config) {
  const blocks = descriptor.split('}, ' + config.FILTER_LABEL + '{');
  if (blocks.length !== 2 || !blocks[0].startsWith('{') || !blocks[1].endsWith('}')) {
    throw new Error(CONFIG.ERRORS.DIRECTORIES.INVALID_DESCRIPTOR);
  }

  const ranges = blocks[0].slice(1).split(config.RANGE_SEPARATOR)
    .map(address => EmployeeDirectoryService_parseRange(address, config, headers.length));
  const filter = blocks[1].slice(0, -1).split(config.FILTER_SEPARATOR);
  const expectedValue = '"' + config.FILTER_KEY.replace(/"/g, '""') + '"';
  if (filter.length !== 2 || filter[1] !== expectedValue) {
    throw new Error(CONFIG.ERRORS.DIRECTORIES.INVALID_FILTER);
  }

  const statusRange = EmployeeDirectoryService_parseRange(filter[0], config, headers.length);
  const statusColumns = headers.flatMap((header, index) =>
    String(header ?? '').trim() === config.STATUS_KEY ? [index + 1] : []
  );
  if (statusColumns.length !== 1 || statusColumns[0] !== statusRange.start ||
      statusRange.start !== statusRange.end) {
    throw new Error(CONFIG.ERRORS.DIRECTORIES.INVALID_STATUS_COLUMN(config.STATUS_KEY));
  }

  const columns = new Set();
  for (const range of ranges) {
    for (let column = range.start; column <= range.end; column++) {
      if (columns.has(column)) throw new Error(CONFIG.ERRORS.DIRECTORIES.OVERLAPPING_COLUMNS);
      columns.add(column);
    }
  }
  return { ranges: ranges, columns: Array.from(columns), statusColumn: statusRange.start };
}

/** Converts an open-ended array range into 1-based column numbers. */
function EmployeeDirectoryService_parseRange(address, config, sourceWidth) {
  const match = /^([A-Z]+)([1-9]\d*):([A-Z]+)$/.exec(address);
  if (!match || Number(match[2]) !== config.SOURCE_START_ROW) {
    throw new Error(CONFIG.ERRORS.DIRECTORIES.OPEN_RANGE_REQUIRED(config.SOURCE_START_ROW));
  }
  const sheetPrefix = SheetUtils_sheetPrefix(config.SOURCE_SHEET);
  const start = SheetUtils_parseStartCell(sheetPrefix + match[1] + match[2]).col;
  const end = SheetUtils_parseStartCell(sheetPrefix + match[3] + match[2]).col;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || end > sourceWidth) {
    throw new Error(CONFIG.ERRORS.DIRECTORIES.COLUMNS_OUT_OF_BOUNDS);
  }
  return { start: start, end: end };
}
