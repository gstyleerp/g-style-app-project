/**
 * A1-notation and spreadsheet ID helpers.
 */

/** 1 -> "A", 27 -> "AA". */
function SheetUtils_columnToLetter(column) {
  let text = '';
  for (let value = column; value > 0; value = Math.floor((value - 1) / 26)) {
    text = String.fromCharCode(65 + (value - 1) % 26) + text;
  }
  return text;
}

/** Quoted sheet name prefix for A1 ranges: 'Sheet name'! */
function SheetUtils_sheetPrefix(sheetName) {
  return "'" + sheetName.replace(/'/g, "''") + "'!";
}

/** Parses a server-side start address like 'Sheet'!A4 into sheet name, row and column (1-based). */
function SheetUtils_parseStartCell(address) {
  const match = String(address || '').match(/^(?:'((?:[^']|'')+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)$/i);
  if (!match) throw new Error('Некорректный адрес назначения в АДМИНКЕ.');
  let col = 0;
  match[3].toUpperCase().split('').forEach(function (c) { col = col * 26 + c.charCodeAt(0) - 64; });
  return { sheet: (match[1] || match[2]).replace(/''/g, "'"), row: Number(match[4]), col: col };
}

/** First sheet row of an A1 range, including open ranges and whole columns. */
function SheetUtils_rangeStartRow(range) {
  const address = range.slice(range.lastIndexOf('!') + 1).replace(/\$/g, '').trim();
  const first = address.split(':')[0];
  if (address.includes(':') && /^[A-Z]+$/i.test(first)) return 1;
  const match = first.match(/^[A-Z]*(\d+)$/i);
  return match ? Number(match[1]) : null;
}

/** Extracts a spreadsheet ID from a raw ID, "d/<ID>" fragment or full URL. */
function SheetUtils_cleanSpreadsheetId(rawId) {
  if (!rawId) return '';
  let id = rawId.toString().trim();
  const match = id.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (id.startsWith('d/')) id = id.substring(2);
  const parts = id.split('/');
  return (parts && parts.length > 0) ? parts[0].trim() : id;
}
