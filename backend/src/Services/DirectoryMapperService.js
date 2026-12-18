/** Project a legacy response without modifying the shared rows or caching a second copy. */
function DirectoryMapperService_mapSource(result, schema, timestamp) {
  if (result.status !== 'success') return result;
  const fields = schema.FIELDS;

  // Employee ranges define the column order even when the last column is empty.
  if (result.headers && result.headers.length !== fields.length) {
    return {
      status: 'error',
      message: `Справочник «${result.directory}»: ожидалось колонок: ${fields.length}, получено: ${result.headers.length}.`
    };
  }

  const { data: rows, sourceRows, ...metadata } = result;
  // Employees are already filtered by source row and status, so do not slice them again.
  let firstRow = schema.DATA_START_ROW;
  if (!result.headers) {
    firstRow = SheetUtils_rangeStartRow(result.range);
    if (!firstRow) {
      return { status: 'error', message: 'Не удалось определить начало диапазона «' + result.range + '».' };
    }
  }
  const start = Math.max(0, schema.DATA_START_ROW - firstRow);
  const columns = schema.COLUMN_INDEXES || fields.map((_, j) => j);
  const data = [];
  for (let i = start; i < rows.length; i++) {
    const row = rows[i];
    if (!schema.COLUMN_INDEXES && row.length > fields.length &&
        row.slice(fields.length).some(DirectoryMapperService_hasValue)) {
      return { status: 'error', message: 'Лишние столбцы в справочнике «' + result.directory + '».' };
    }
    if (!columns.some(index => DirectoryMapperService_hasValue(row[index]))) continue;
    const record = {};
    for (let j = 0; j < fields.length; j++) {
      const { key, type } = fields[j];
      try {
        record[key] = DirectoryNormalizerService_value(row[columns[j]], type);
      } catch (error) {
        const rowNumber = sourceRows?.[i] ?? firstRow + i;
        return {
          status: 'error',
          message: `Справочник «${result.directory}», строка ${rowNumber}, поле ${key}: ожидается ${type}.`
        };
      }
    }
    data.push(record);
  }
  return { ...metadata, timestamp, data };
}

function DirectoryMapperService_hasValue(value) {
  return String(value ?? '').trim() !== '';
}
