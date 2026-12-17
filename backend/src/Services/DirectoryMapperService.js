/** Normalize labels only; never change the displayed cell values sent to the client. */
function DirectoryMapperService_normalize(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Project a legacy response without modifying the shared rows or caching a second copy. */
function DirectoryMapperService_mapSource(result, ids, schemas) {
  const items = {};
  if (result.status !== 'success') {
    ids.forEach(id => { items[id] = result; });
    return items;
  }

  const rows = result.data;
  const first = rows.findIndex(row => row.some(DirectoryMapperService_hasValue));
  if (first === -1) {
    ids.forEach(id => { items[id] = { ...result, data: [] }; });
    return items;
  }

  const blocks = {};
  for (const id of ids) {
    const schema = schemas[id];
    if (!schema.BLOCK_HEADERS) {
      const start = schema.HEADER_ROWS ?? (DirectoryMapperService_isHeader(rows[first], schema) ? first + 1 : first);
      items[id] = DirectoryMapperService_project(result, schema, start, rows.length, 0);
      continue;
    }
    blocks[id] = DirectoryMapperService_findBlock(rows, schema);
    if (!blocks[id]) {
      // Never mix the two directories or mark a partial snapshot as synchronized.
      const message = 'Не найдены заголовки справочника «' + result.directory + '»: ' + schema.BLOCK_HEADERS.join(', ');
      ids.forEach(key => { items[key] = { status: 'error', message }; });
      return items;
    }
  }

  // Only a subsequent block in the same columns ends a vertical list.
  for (const [id, block] of Object.entries(blocks)) {
    let end = rows.length;
    for (const next of Object.values(blocks)) {
      if (next.column === block.column && next.top > block.row) end = Math.min(end, next.top);
    }
    items[id] = DirectoryMapperService_project(result, schemas[id], block.row + 1, end, block.column);
  }
  return items;
}

function DirectoryMapperService_project(result, schema, start, end, column) {
  const keys = schema.KEYS;
  const columns = schema.COLUMN_INDEXES || keys.map((_, j) => column + j);
  const data = [];
  for (let i = start; i < end; i++) {
    const row = result.data[i];
    if (!schema.BLOCK_HEADERS && !schema.COLUMN_INDEXES && row.length > keys.length &&
        row.slice(keys.length).some(DirectoryMapperService_hasValue)) {
      return { status: 'error', message: 'Лишние столбцы в справочнике «' + result.directory + '».' };
    }
    if (!columns.some(index => DirectoryMapperService_hasValue(row[index]))) continue;
    const record = {};
    keys.forEach((key, j) => { record[key] = row[columns[j]] ?? ''; });
    data.push(record);
  }
  return { ...result, data };
}

function DirectoryMapperService_hasValue(value) {
  return String(value ?? '').trim() !== '';
}

function DirectoryMapperService_isHeader(row, schema) {
  if (!schema.HEADER_MATCH) return false;
  return Object.entries(schema.HEADER_MATCH).every(([key, label]) =>
    DirectoryMapperService_normalize(row[schema.KEYS.indexOf(key)]) === DirectoryMapperService_normalize(label)
  );
}

function DirectoryMapperService_findBlock(rows, schema) {
  const labels = schema.BLOCK_HEADERS.map(DirectoryMapperService_normalize);
  for (let row = 0; row < rows.length; row++) {
    const cells = rows[row].map(DirectoryMapperService_normalize);
    const column = cells.findIndex((_, offset) => labels.every((label, i) => cells[offset + i] === label));
    if (column === -1) continue;
    let top = row;
    if (schema.BLOCK_TITLE) {
      const title = DirectoryMapperService_normalize(schema.BLOCK_TITLE);
      for (let i = row - 1; i >= 0; i--) {
        const label = DirectoryMapperService_normalize(rows[i][column]);
        if (!label) continue;
        if (label === title) top = i;
        break;
      }
    }
    return { row, column, top };
  }
  return null;
}
