/**
 * Individual selection of the employee directory for a Monitor type.
 * Dependencies: DirectoryService (registry, monitor type matching), DirectoryRepository, SheetUtils.
 */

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

/**
 * Selects the columns assigned to the requested Monitor type.
 * Headers and data follow the order of the ranges from the coordinate array.
 * @param {string} requestedMonitorType Monitor type from the Web App request.
 * @param {Object} [registryEntry] Row already selected by the mobile directory key.
 * @param {number} [dataStartRow] First source row to consider before filtering by status.
 * @returns {Object} Directory record for the response, or an error record.
 */
function EmployeeDirectoryService_getData(requestedMonitorType, registryEntry, dataStartRow) {
  const config = EmployeeDirectoryService_getConfig();
  const directory = config.SOURCE_SHEET;
  const monitorType = String(requestedMonitorType ?? '').trim().toLowerCase();

  if (!monitorType) {
    return { status: 'error', message: 'Для справочника «' + directory + '» требуется указать тип Монитора.' };
  }

  try {
    const entries = registryEntry ? [registryEntry] : DirectoryService_getTimestamps(null).timestamps.filter(
      item => item.directory.toLowerCase().trim() === directory.toLowerCase()
    );
    if (entries.length !== 1) {
      return { status: 'error', message: 'В реестре настроек нужна одна строка для «' + directory + '».' };
    }

    const entry = entries[0];
    if (!entry.monitorType || !DirectoryService_matchesMonitorType(entry, monitorType)) {
      return { status: 'error', message: 'Справочник «' + directory + '» не назначен этому типу Монитора.' };
    }
    if (!entry.targetSheet || !entry.startCell) {
      return { status: 'error', message: 'Для справочника «' + directory + '» не настроено место выгрузки.' };
    }

    const spreadsheetId = DirectoryRepository_getSpreadsheet().getId();
    const monitorColumn = config.TARGET_MONITOR_COL;
    const arrayColumn = config.TARGET_ARRAY_COL;
    const firstColumn = Math.min(monitorColumn, arrayColumn);
    const monitorOffset = monitorColumn - firstColumn;
    const arrayOffset = arrayColumn - firstColumn;
    const sourcePrefix = SheetUtils_sheetPrefix(directory);
    const settingsRange = SheetUtils_sheetPrefix(config.TARGET_SHEET) +
      SheetUtils_columnToLetter(firstColumn) + config.TARGET_START_ROW + ':' +
      SheetUtils_columnToLetter(Math.max(monitorColumn, arrayColumn));
    const [settings, sourceHeaders] = DirectoryRepository_batchGetValues(spreadsheetId, [
      settingsRange,
      sourcePrefix + config.HEADER_ROW + ':' + config.HEADER_ROW
    ]);
    const descriptors = settings.filter(row => String(row[monitorOffset] ?? '').trim().toLowerCase() === monitorType);
    if (descriptors.length !== 1) {
      return { status: 'error', message: 'Для типа Монитора требуется ровно одна строка с массивом координат.' };
    }
    const descriptor = String(descriptors[0][arrayOffset] ?? '').trim();
    if (!descriptor) {
      return { status: 'error', message: 'Для типа Монитора не заполнен массив координат.' };
    }

    const headers = sourceHeaders[0] || [];
    const plan = EmployeeDirectoryService_parseDescriptor(descriptor, headers, config);
    const selectedHeaders = plan.columns.map(column => String(headers[column - 1] ?? ''));

    // The timestamp comparison is kept. The array is validated before the cache is read,
    // so a previously cached list cannot hide a removed or broken setting.
    const cacheConfig = CONFIG.DIRECTORIES.CACHE;
    const cache = CacheService.getScriptCache();
    const firstDataRow = dataStartRow ?? (config.HEADER_ROW + 1);
    const cacheKey = cacheConfig.EMPLOYEE_KEY_PREFIX + encodeURIComponent(monitorType) +
      (dataStartRow ? ':row' + firstDataRow : '');
    const cachedText = cache.get(cacheKey);
    if (cachedText) {
      const cached = JSON.parse(cachedText);
      if ((!dataStartRow || cached.sourceRows) &&
          cached.directory === entry.directory && cached.timestamp === entry.timestamp && cached.range === descriptor &&
          cached.targetSheet === entry.targetSheet && cached.startCell === entry.startCell &&
          cached.monitorType === entry.monitorType && cached.headers?.length === selectedHeaders.length &&
          selectedHeaders.every((header, index) => cached.headers[index] === header)) {
        return cached;
      }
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
    const blocks = DirectoryRepository_batchGetValues(spreadsheetId, addresses);
    // Compare the header from the second read: if columns shifted between requests,
    // the response over already verified addresses could take another column's fields.
    const dataHeaders = blocks.map(block => block[0] || []);
    const headersMatch = plan.ranges.every((range, index) => {
      const expected = headers.slice(range.start - 1, range.end);
      return expected.every((header, offset) => (dataHeaders[index][offset] ?? '') === (header ?? ''));
    });
    if (!headersMatch || dataHeaders[statusBlock][statusOffset] !== headers[plan.statusColumn - 1]) {
      throw new Error('Заголовки источника изменились во время чтения.');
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
    if (dataStartRow) result.sourceRows = [];
    const statusRows = blocks[statusBlock];
    for (let rowIndex = firstDataRow - config.SOURCE_START_ROW; rowIndex < statusRows.length; rowIndex++) {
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
      if (dataStartRow) result.sourceRows.push(config.SOURCE_START_ROW + rowIndex);
    }

    try {
      const payload = JSON.stringify(result);
      if (payload.length < cacheConfig.MAX_PAYLOAD_LENGTH) cache.put(cacheKey, payload, cacheConfig.DATA_TTL_SEC);
    } catch (error) {
      // The cache is auxiliary: the built response can be returned without it.
    }
    return result;
  } catch (error) {
    return { status: 'error', message: 'Не удалось сформировать справочник «' + directory + '». ' + error.message };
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
    throw new Error('Некорректный формат массива координат.');
  }

  const ranges = blocks[0].slice(1).split(config.RANGE_SEPARATOR)
    .map(address => EmployeeDirectoryService_parseRange(address, config, headers.length));
  const filter = blocks[1].slice(0, -1).split(config.FILTER_SEPARATOR);
  const expectedValue = '"' + config.FILTER_KEY.replace(/"/g, '""') + '"';
  if (filter.length !== 2 || filter[1] !== expectedValue) {
    throw new Error('Некорректное условие фильтрации сотрудников.');
  }

  const statusRange = EmployeeDirectoryService_parseRange(filter[0], config, headers.length);
  const statusColumns = headers.flatMap((header, index) =>
    String(header ?? '').trim() === config.STATUS_KEY ? [index + 1] : []
  );
  if (statusColumns.length !== 1 || statusColumns[0] !== statusRange.start ||
      statusRange.start !== statusRange.end) {
    throw new Error('Условие фильтрации не указывает на единственный столбец «' + config.STATUS_KEY + '».');
  }

  const columns = new Set();
  for (const range of ranges) {
    for (let column = range.start; column <= range.end; column++) {
      if (columns.has(column)) throw new Error('Диапазоны столбцов пересекаются.');
      columns.add(column);
    }
  }
  return { ranges: ranges, columns: Array.from(columns), statusColumn: statusRange.start };
}

/** Converts an open-ended array range into 1-based column numbers. */
function EmployeeDirectoryService_parseRange(address, config, sourceWidth) {
  const match = /^([A-Z]+)([1-9]\d*):([A-Z]+)$/.exec(address);
  if (!match || Number(match[2]) !== config.SOURCE_START_ROW) {
    throw new Error('В массиве требуется открытый диапазон от строки ' + config.SOURCE_START_ROW + '.');
  }
  const sheetPrefix = SheetUtils_sheetPrefix(config.SOURCE_SHEET);
  const start = SheetUtils_parseStartCell(sheetPrefix + match[1] + match[2]).col;
  const end = SheetUtils_parseStartCell(sheetPrefix + match[3] + match[2]).col;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || end > sourceWidth) {
    throw new Error('Массив содержит столбцы вне ширины заголовков источника.');
  }
  return { start: start, end: end };
}
