/** Чтение effectiveValue и userEnteredValue, A1 и сетки одним существующим REST-вызовом. */
function StockRepository_read() {
  const config = CONFIG.REGISTRATION.STOCK, start = RegistrationRepository_parseStart(config.dataRange.split(':')[0]);
  const result = RegistrationRepository_sheetsApi(config.spreadsheetId, ':getByDataFilter', {
    dataFilters: [{ a1Range: config.readRange }, { a1Range: config.timestampRange }], includeGridData: true
  }, { fields: 'sheets(properties(sheetId,title,gridProperties),data(startRow,startColumn,rowData(values(userEnteredValue,effectiveValue))))' });
  const sheet = (result.sheets || []).find(function(item) { return item.properties.title === start.sheet; });
  if (!sheet || !Number.isInteger(sheet.properties.gridProperties.rowCount) ||
      sheet.properties.gridProperties.columnCount < 15) throw RegistrationDiagnostics_error('STOCK_GRID', 'Некорректна структура склада.');
  const cells = new Map(), timestamp = RegistrationRepository_parseStart(config.timestampRange);
  (sheet.data || []).forEach(function(block) {
    (block.rowData || []).forEach(function(row, r) {
      (row.values || []).forEach(function(cell, c) {
        cells.set((r + (block.startRow || 0) + 1) + ',' + (c + (block.startColumn || 0) + 1), cell);
      });
    });
  });
  const rows = [], columns = StockService_columns();
  let last = start.row - 1;
  for (let row = start.row; row <= sheet.properties.gridProperties.rowCount; row++) {
    const entered = [], values = [];
    for (let col = 1; col <= 15; col++) {
      const cell = cells.get(row + ',' + col);
      values.push(RegistrationRepository_effectiveValue(cell));
      entered.push(cell && cell.userEnteredValue || null);
    }
    const primary = Object.keys(columns).filter(function(key) { return key !== 'balance'; })
      .some(function(key) { return !RegistrationService_blank(values[columns[key]]); });
    if (primary) { rows.push({ row: row, values: values, entered: entered }); last = row; }
  }
  const stamp = cells.get(timestamp.row + ',' + timestamp.col);
  return { rows: rows, nextRow: last + 1, sheetId: sheet.properties.sheetId,
    gridRows: sheet.properties.gridProperties.rowCount, timestampEntered: stamp && stamp.userEnteredValue || null };
}

function StockRepository_write(stock) {
  const config = CONFIG.REGISTRATION.STOCK;
  if (!stock.growth) { RegistrationRepository_writeBook(config.spreadsheetId, stock.edits); return; }
  /** @type {object[]} */
  const requests = [{ appendDimension: { sheetId: stock.snapshot.sheetId, dimension: 'ROWS', length: stock.growth } }];
  // Формат дат новых физических строк наследуем без копирования значений и формул.
  const formatParts = config.dateFormatRange.split(':');
  const formatStart = RegistrationRepository_parseStart(formatParts[0]);
  const formatEnd = RegistrationRepository_parseStart("'" + formatStart.sheet.replace(/'/g, "''") + "'!" + formatParts[1]);
  const formatRow = Math.max(formatStart.row, stock.snapshot.nextRow - 1) - 1;
  if (formatRow < stock.snapshot.gridRows) requests.push({ copyPaste: {
    source: { sheetId: stock.snapshot.sheetId, startRowIndex: formatRow, endRowIndex: formatRow + 1,
      startColumnIndex: formatStart.col - 1, endColumnIndex: formatEnd.col },
    destination: { sheetId: stock.snapshot.sheetId, startRowIndex: stock.snapshot.gridRows,
      endRowIndex: stock.snapshot.gridRows + stock.growth,
      startColumnIndex: formatStart.col - 1, endColumnIndex: formatEnd.col },
    pasteType: 'PASTE_FORMAT'
  } });
  stock.edits.forEach(function(edit) {
    requests.push({ updateCells: { start: { sheetId: edit.sheetId, rowIndex: edit.row - 1, columnIndex: edit.col - 1 },
      rows: edit.values.map(function(row) { return { values: row.map(function(value) {
        const entered = RegistrationRepository_rawEntered(value); return entered ? { userEnteredValue: entered } : {};
      }) }; }), fields: 'userEnteredValue' } });
  });
  const result = RegistrationRepository_sheetsApi(config.spreadsheetId, ':batchUpdate', { requests: requests });
  if (result.spreadsheetId !== config.spreadsheetId || !result.replies || result.replies.length !== requests.length) {
    throw RegistrationDiagnostics_error('WRITE_UNCERTAIN', 'Не подтверждена полная складская запись.');
  }
}
