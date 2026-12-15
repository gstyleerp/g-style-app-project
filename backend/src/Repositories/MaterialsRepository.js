function MaterialsRepository_read(ss) {
  const config = CONFIG.REGISTRATION.MATERIALS_REFERENCE;
  const sheet = ss.getSheetByName(config.SOURCE_SHEET);
  const data = sheet.getRange(config.SOURCE_DATA_RANGE);
  const headers = sheet.getRange(config.SOURCE_GROUPS_RANGE);
  const groups = headers.getValues()[0];
  const row = data.getRow();
  const count = Math.max(0, Math.min(sheet.getLastRow(), data.getLastRow()) - row + 1);
  const width = data.getNumColumns();
  return {
    width, groups,
    materials: count ? sheet.getRange(row, data.getColumn(), count, width).getValues() : [],
    compatibility: count ? sheet.getRange(row, headers.getColumn(), count, groups.length).getValues() : []
  };
}

function MaterialsRepository_publish(ss, width, output) {
  const config = CONFIG.REGISTRATION.MATERIALS_REFERENCE;
  const target = ss.getSheetByName(config.TARGET_SHEET);
  const start = target.getRange(config.TARGET_START_CELL);
  const row = start.getRow(), col = start.getColumn();
  const oldRows = target.getLastRow() - row + 1;
  if (config.CLEAR_OLD_REFERENCE && oldRows > 0) {
    target.getRange(row, col, oldRows, width).clearContent();
  }
  if (output.length) target.getRange(row, col, output.length, width).setValues(output);
  target.getRange(config.TIMESTAMP_CELL).setValue(new Date()).setNumberFormat('dd.MM.yyyy HH:mm:ss');
  ss.getSheetByName(config.SOURCE_SHEET).getRange(config.CLEAR_CELL).clearContent();
}
