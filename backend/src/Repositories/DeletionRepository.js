/** Читает заголовки по опубликованному имени листа и получает его фактический sheetId. */
function DeletionRepository_layout(code, spreadsheetId, schema) {
  const config = CONFIG.REGISTRATION.DELETE;
  const row = Number(/^(\d+):\1$/.exec(config.header)?.[1]);
  const start = RegistrationRepository_parseStart("'Реестр'!" + config.start).row;
  if (!Number.isSafeInteger(row) || row < 1 || start <= row) throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Некорректная строка заголовков.');
  const title = schema?.sheetName;
  if (spreadsheetId !== schema?.spreadsheetId || typeof title !== 'string' || !title) {
    throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Целевой лист не подтверждён настройками реестра.');
  }
  const a1Range = "'" + title.replace(/'/g, "''") + "'!" + config.header;
  const reply = RegistrationRepository_sheetsApi(spreadsheetId, ':getByDataFilter', { dataFilters: [{ a1Range }] },
    { fields: 'sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),' +
      'data(startRow,startColumn,rowData(values(effectiveValue))))' });
  const sheet = reply.sheets?.find(item => item.properties?.title === title);
  if (!sheet) throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Целевой лист не подтверждён настройками реестра.');
  const header = sheet.data?.find(block => (block.startRow || 0) === row - 1);
  const values = header?.rowData?.[0]?.values || [];
  const exact = name => {
    const matches = values.map((cell, i) => cell.effectiveValue?.stringValue === name ? i + 1 : 0).filter(Boolean);
    if (matches.length !== 1) throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Отсутствует либо дублируется обязательный заголовок.');
    return matches[0] + (header.startColumn || 0);
  };
  const idColumn = exact(config.idHeader);
  const statusColumn = exact(config.statusHeader);
  const sourceColumns = [exact(config.sourceFields[code][0]),
    ...config.sourceFields[code].slice(1).map(key => schema.columns?.[key]), exact(config.registrationDate)];
  if (sourceColumns.some(col => !Number.isSafeInteger(col) || col <= 0 ||
      col > sheet.properties.gridProperties.columnCount) ||
      new Set([idColumn, statusColumn, ...sourceColumns]).size !== sourceColumns.length + 2) {
    throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Карта складских реквизитов реестра требует обновления.');
  }
  const placementFields = config.placementFields[code];
  const placementColumns = placementFields.map(key => key === null ? null : schema.columns?.[key]);
  const validPlacement = placementColumns.every((col, i) => placementFields[i] === null ||
    Number.isSafeInteger(col) && col > 0 && col <= sheet.properties.gridProperties.columnCount &&
    ![idColumn, statusColumn, ...sourceColumns].includes(col)) && new Set(placementColumns).size === placementColumns.length;
  return { spreadsheetId, sheetId: sheet.properties.sheetId ?? 0, sheet: title,
    start, headerRow: row, idColumn, statusColumn, sourceColumns,
    placementColumns: validPlacement ? placementColumns : null,
    end: sheet.properties.gridProperties.rowCount };
}

/**
 * Одним пакетным запросом читает нужные столбцы. Из найденных ID
 * сохраняет все совпадения, включая физические номера строк.
 */
function DeletionRepository_read(layout, requested, materialKeys, withPlacement) {
  const columns = [layout.idColumn, layout.statusColumn, ...layout.sourceColumns];
  const placementColumns = withPlacement && layout.placementColumns;
  if (placementColumns) columns.push(...placementColumns.filter(Boolean));
  const escaped = "'" + layout.sheet.replace(/'/g, "''") + "'!";
  const load = (top, end = '') => RegistrationRepository_values(layout.spreadsheetId, columns.map(col => {
    const name = RegistrationRepository_column(col);
    return escaped + name + top + ':' + name + end;
  }));
  const wanted = requested && new Set(requested), found = new Map();
  const collect = (values, top) => {
    for (const [i, row] of values[0].entries()) {
      const key = DeletionService_id(row[0]);
      if (key === null || wanted && !wanted.has(key)) continue;
      const name = values[3][i]?.[0] ?? '', nr = values[4][i]?.[0] ?? '';
      if (materialKeys && !materialKeys.has(StockService_key(name, nr))) continue;
      if (!found.has(key)) found.set(key, []);
      found.get(key).push({ row: top + i, id: key, rawId: row[0],
        status: values[1][i]?.[0] ?? '', type: values[2][i]?.[0] ?? '',
        name, nr, quantity: values[5][i]?.[0] ?? '',
        date: values[6][i]?.[0] ?? '',
        ...(placementColumns ? { placement: {
          zone: values[7][i]?.[0] ?? '', master: placementColumns[1] ? values[8][i]?.[0] ?? '' : ''
        } } : {}) });
    }
  };
  if (layout.start > layout.end) return found;
  try { collect(load(layout.start), layout.start); }
  catch (error) {
    if (!/HTTP (413|414)|(?:response|payload).{0,35}(?:size|too large)/i.test(String(error.message))) throw error;
    const size = CONFIG.REGISTRATION.DELETE.fallbackRows;
    for (let top = layout.start; top <= layout.end; top += size) {
      collect(load(top, String(Math.min(top + size - 1, layout.end))), top);
    }
  }
  return found;
}

/** Сверяет адрес, идентичность строки и исходное либо целевое значение одним снимком книги. */
function DeletionRepository_compare(book, edits) {
  const ranges = new Set();
  for (const edit of edits) {
    ranges.add(RegistrationRepository_range(edit.sheet, edit.row, edit.col, 1, 1));
    for (const guard of edit.guards) ranges.add(RegistrationRepository_range(edit.sheet, guard.row ?? edit.row, guard.col, 1, 1));
  }
  const result = RegistrationRepository_sheetsApi(book, ':getByDataFilter',
    { dataFilters: [...ranges].map(a1Range => ({ a1Range })) },
    { fields: 'sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(userEnteredValue))))' });
  const sheets = new Map();
  for (const sheet of result.sheets || []) {
    const values = new Map();
    for (const block of sheet.data || []) {
      const row = (block.startRow || 0) + 1, col = (block.startColumn || 0) + 1;
      (block.rowData || []).forEach((entry, i) => (entry.values || []).forEach((cell, j) => {
        values.set((row + i) + ':' + (col + j), cell.userEnteredValue);
      }));
    }
    sheets.set(sheet.properties.title, { sheetId: sheet.properties.sheetId ?? 0, values });
  }
  let before = true, after = true;
  for (const edit of edits) {
    const read = sheets.get(edit.sheet);
    if (read?.sheetId !== edit.sheetId ||
        edit.guards.some(guard => RegistrationRepository_enteredKey(guard.value) !==
          RegistrationRepository_enteredKey(read.values.get((guard.row ?? edit.row) + ':' + guard.col)))) return 'conflict';
    const value = RegistrationRepository_enteredKey(read.values.get(edit.row + ':' + edit.col));
    before = before && value === RegistrationRepository_enteredKey(edit.before);
    after = after && value === RegistrationRepository_enteredKey(edit.after);
  }
  return after ? 'after' : before ? 'before' : 'conflict';
}

/** Объединяет соседние строки одной колонки и отправляет один атомарный пакет книги. */
function DeletionRepository_write(book, edits) {
  const runs = [];
  for (const item of edits.slice().sort((a, b) => a.sheetId - b.sheetId || a.col - b.col || a.row - b.row)) {
    const rows = { values: [item.after ? { userEnteredValue: item.after } : {}] };
    const tail = runs[runs.length - 1];
    if (tail && tail.sheetId === item.sheetId && tail.col === item.col && tail.row + tail.rows.length === item.row) {
      tail.rows.push(rows);
    } else runs.push({ sheetId: item.sheetId, row: item.row, col: item.col, rows: [rows] });
  }
  const requests = runs.map(({ sheetId, row, col, rows }) => ({
    updateCells: { start: { sheetId, rowIndex: row - 1, columnIndex: col - 1 },
      rows, fields: 'userEnteredValue' }
  }));
  const reply = RegistrationRepository_sheetsApi(book, ':batchUpdate', { requests });
  if (reply.spreadsheetId !== book || reply.replies?.length !== requests.length) {
    throw RegistrationDiagnostics_error('WRITE_UNCERTAIN', 'Пакет удаления не подтверждён.');
  }
}
