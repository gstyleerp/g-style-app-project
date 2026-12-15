/**
 * Spreadsheet access for directory synchronization. Data access only, no caching or business logic.
 */

function DirectoryRepository_getSpreadsheet() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET.ID);
}

/** Reads raw registry rows (display values) from the settings sheet. Returns [] when the registry is empty. */
function DirectoryRepository_readRegistryRows(spreadsheet) {
  const settings = CONFIG.SHEETS.DIRECTORY_SETTINGS;
  const sheet = (spreadsheet || DirectoryRepository_getSpreadsheet()).getSheetByName(settings.NAME);

  if (!sheet) {
    throw new Error(`Лист "${settings.NAME}" не найден в Установочной таблице`);
  }

  const startRange = sheet.getRange(settings.REGISTRY_START_CELL);
  const startRow = startRange.getRow();
  const startColumn = startRange.getColumn();
  const lastRow = sheet.getLastRow();

  if (lastRow < startRow) {
    return [];
  }

  return sheet
    .getRange(startRow, startColumn, lastRow - startRow + 1, settings.REGISTRY_COLUMN_COUNT)
    .getDisplayValues();
}

function DirectoryRepository_touchSuppliers(ss) {
  const server = CONFIG.REGISTRATION.SERVER;
  ss.getSheetByName(server.registries.RP.sheet).getRange(server.supplierTimestampCell)
    .setValue(new Date()).setNumberFormat('dd.MM.yyyy H:mm:ss');
}

/** Reads display values of an A1 range from the given table. Falls back to the central table. */
function DirectoryRepository_readRange(tableId, range) {
  let targetSs;
  const activeSs = DirectoryRepository_getSpreadsheet();
  const cleanId = SheetUtils_cleanSpreadsheetId(tableId);

  if (!cleanId || cleanId === activeSs.getId()) {
    targetSs = activeSs;
  } else {
    try {
      targetSs = SpreadsheetApp.openById(cleanId);
    } catch (err) {
      targetSs = activeSs;
    }
  }

  return targetSs.getRange(range).getDisplayValues();
}

/** Reads several ranges with one Sheets API request, formatted as displayed in the sheet. */
function DirectoryRepository_batchGetValues(spreadsheetId, ranges) {
  const response = Sheets.Spreadsheets.Values.batchGet(spreadsheetId, {
    ranges: ranges,
    majorDimension: 'ROWS',
    valueRenderOption: 'FORMATTED_VALUE'
  });
  if (response.valueRanges?.length !== ranges.length) {
    throw new Error('Получен неполный ответ пакетного чтения.');
  }
  return response.valueRanges.map(range => range.values || []);
}
