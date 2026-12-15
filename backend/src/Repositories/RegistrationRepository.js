/**
 * G-STYLE ERP — транспорт Sheets API и адресная компенсация, v1.2.
 *
 * RegistrationRepository_values читает вычисленные значения пакетами; RegistrationRepository_writeBook записывает RAW.
 * RegistrationRepository_snapshot сохраняет userEnteredValue только изменяемых ячеек: формулы,
 * строки, числа, FALSE и пустоты различаются. RegistrationRepository_restore восстанавливает
 * эти же ячейки через UpdateCells, не трогая форматирование и соседние колонки.
 * Проверенные пустые APPEND не удерживают старые матрицы; соседние ячейки
 * компенсации объединяются. Буфер используется только в текущем выполнении.
 *
 * Запись и компенсация вызываются под центральной ScriptLock.
 * При новом выполнении после жёсткого прерывания автоматического восстановления нет.
 */

/** REST-вызов без автоматического повторения записей с неопределённым исходом. */
function RegistrationRepository_sheetsApi(spreadsheetId, suffix, body, query) {
  const params = [];
  Object.keys(query || {}).forEach(function(key) {
    const items = Array.isArray(query[key]) ? query[key] : [query[key]];
    items.forEach(function(value) {
      params.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
    });
  });
  const endpoint = 'https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(spreadsheetId) + suffix + (params.length ? '?' + params.join('&') : '');
  /** @type {GoogleAppsScript.URL_Fetch.URLFetchRequestOptions} */
  const options = {
    method: body === undefined ? 'get' : 'post',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  };
  if (body !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  let response;
  try { response = UrlFetchApp.fetch(endpoint, options); }
  catch (error) {
    if (suffix === '/values:batchUpdate' || suffix === ':batchUpdate') {
      throw RegistrationDiagnostics_errorWithCause('WRITE_UNKNOWN', 'Не установлен исход сетевого запроса записи Sheets API.',
        'sheets.write', 'SHEETS_WRITE_TRANSPORT_FAILED', error);
    }
    throw RegistrationDiagnostics_errorWithCause('SHEETS_API', 'Не удалось прочитать данные Sheets API.',
      'sheets.read', 'SHEETS_READ_TRANSPORT_FAILED', error);
  }
  const code = response.getResponseCode();
  // Ответ API может содержать исходные данные. Не переносим его в журнал ошибок.
  if (code >= 500 && (suffix === '/values:batchUpdate' || suffix === ':batchUpdate')) {
    throw RegistrationDiagnostics_error('WRITE_UNKNOWN', 'Не установлен исход записи Sheets API: HTTP ' + code);
  }
  if (code < 200 || code >= 300) throw RegistrationDiagnostics_error('SHEETS_API', 'Ошибка Sheets API: HTTP ' + code);
  try { return JSON.parse(response.getContentText()); }
  catch (err) {
    throw RegistrationDiagnostics_errorWithCause('SHEETS_RESPONSE', 'Некорректный ответ Sheets API.',
      'sheets.response', 'SHEETS_RESPONSE_PARSE_FAILED', err);
  }
}

/** Одно пакетное чтение вычисленных значений, включая числовые даты Sheets. */
function RegistrationRepository_values(spreadsheetId, ranges) {
  if (!ranges.length) return [];
  const result = RegistrationRepository_sheetsApi(spreadsheetId, '/values:batchGet', undefined, {
    ranges: ranges, valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'SERIAL_NUMBER'
  });
  if (!result.valueRanges || result.valueRanges.length !== ranges.length) {
    throw RegistrationDiagnostics_error('SHEETS_RESPONSE', 'Неполный ответ пакетного чтения.');
  }
  return result.valueRanges.map(function(item) { return item.values || []; });
}

/** Кавычки названия листа обязательны; адреса формирует только сервер. */
function RegistrationRepository_range(sheet, row, col, rows, cols) {
  return "'" + sheet.replace(/'/g, "''") + "'!" + RegistrationRepository_column(col) + row +
    ':' + RegistrationRepository_column(col + cols - 1) + (row + rows - 1);
}

function RegistrationRepository_column(column) {
  let text = '';
  for (let value = column; value > 0; value = Math.floor((value - 1) / 26)) {
    text = String.fromCharCode(65 + (value - 1) % 26) + text;
  }
  return text;
}

/** Разбор серверного адреса из АДМИНКИ; произвольные адреса клиента не принимаются. */
function RegistrationRepository_parseStart(address) {
  const match = String(address || '').match(/^(?:'((?:[^']|'')+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)$/i);
  if (!match) throw RegistrationDiagnostics_error('ADMIN_CONFIG', 'Некорректный адрес назначения в АДМИНКЕ.');
  let col = 0;
  match[3].toUpperCase().split('').forEach(function(c) { col = col * 26 + c.charCodeAt(0) - 64; });
  return { sheet: (match[1] || match[2]).replace(/''/g, "'"), row: Number(match[4]), col: col };
}

/**
 * Читает метаданные и старые значения всех запланированных диапазонов книги.
 * @param {string} spreadsheetId Книга назначения из АДМИНКИ.
 * @param {Array<Object>} edits Точные прямоугольники записи.
 * @param {boolean} [withEffective] Сохранить также вычисленные значения для плана изменений №54.
 * @return {Array<Object>} Те же изменения с before, sheetId и при необходимости effective.
 * Ошибка границ выявляется при подготовке буфера до первой записи реестров.
 */
function RegistrationRepository_snapshot(spreadsheetId, edits, withEffective) {
  if (!edits.length) return edits;
  // POST-чтение DataFilter не ограничивает число точечных групп длиной URL.
  const result = RegistrationRepository_sheetsApi(spreadsheetId, ':getByDataFilter', {
    dataFilters: Array.from(new Set(edits.map(function(e) {
      // После неудавшегося расширения будущие строки могут ещё не существовать.
      // Открытый диапазон позволяет установить это тем же чтением метаданных.
      return e.allowAbsentRows ? "'" + e.sheet.replace(/'/g, "''") + "'!A:O" :
        RegistrationRepository_range(e.sheet, e.row, e.col, e.values.length, e.values[0].length);
    }))).map(function(range) { return { a1Range: range }; }), includeGridData: true
  }, {
    fields: 'sheets(properties(sheetId,title,gridProperties),data(startRow,startColumn,rowData(values(userEnteredValue' +
      (withEffective ? ',effectiveValue' : '') + '))))'
  });
  edits.forEach(function(edit) {
    const sheet = (result.sheets || []).find(function(s) { return s.properties.title === edit.sheet; });
    if (!sheet) throw RegistrationDiagnostics_error('TARGET_SHEET', 'Не найден лист назначения: ' + edit.sheet);
    const grid = sheet.properties.gridProperties;
    const rows = edit.values.length, cols = edit.values[0].length;
    if ((!edit.allowAbsentRows && edit.row + rows - 1 > grid.rowCount) || edit.col + cols - 1 > grid.columnCount) {
      throw RegistrationDiagnostics_error('TARGET_GRID', 'Диапазон регистрации выходит за сетку листа: ' + edit.sheet);
    }
    edit.sheetId = sheet.properties.sheetId;
    const effective = withEffective ? Array.from({ length: rows }, () => Array(cols).fill('')) : null;
    edit.before = Array.from({ length: rows }, function(_, r) {
      return Array.from({ length: cols }, function(_, c) {
        const row = edit.row - 1 + r, col = edit.col - 1 + c;
        for (const data of sheet.data || []) {
          const rr = row - (data.startRow || 0), cc = col - (data.startColumn || 0);
          const cells = rr >= 0 && data.rowData && data.rowData[rr];
          const cell = cells && cc >= 0 && cells.values && cells.values[cc];
          if (!cell || !cell.userEnteredValue && !(withEffective && cell.effectiveValue)) continue;
          if (effective) effective[r][c] = RegistrationRepository_effectiveValue(cell);
          return cell.userEnteredValue ? JSON.parse(JSON.stringify(cell.userEnteredValue)) : null;
        }
        return null;
      });
    });
    if (effective) edit.effective = effective;
  });
  return edits;
}

/**
 * Запись всех изменений одной книги одним values.batchUpdate с RAW.
 * @param {string} spreadsheetId Серверная книга назначения.
 * @param {Array<Object>} edits Подготовленные изменения одной книги.
 * @return {Object} Проверенное подтверждение API без перечитывания значений.
 * @throws {Error} Ошибка API или неопределённое/несоответствующее подтверждение.
 */
function RegistrationRepository_writeBook(spreadsheetId, edits) {
  const data = edits.map(function(e) {
    return { range: RegistrationRepository_range(e.sheet, e.row, e.col, e.values.length, e.values[0].length),
      majorDimension: 'ROWS', values: e.values };
  });
  const result = RegistrationRepository_sheetsApi(spreadsheetId, '/values:batchUpdate', {
    valueInputOption: 'RAW', includeValuesInResponse: false, data: data
  });
  if (result.spreadsheetId !== spreadsheetId || !result.responses || result.responses.length !== edits.length) {
    throw RegistrationDiagnostics_error('WRITE_UNCERTAIN', 'Неполное подтверждение записи.');
  }
  result.responses.forEach(function(response, i) {
    const e = edits[i], rows = e.values.length, cols = e.values[0].length;
    const match = String(response.updatedRange || '').match(/^(.*)!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i);
    const start = match && RegistrationRepository_parseStart(match[1] + '!' + match[2] + match[3]);
    const end = match && RegistrationRepository_parseStart(match[1] + '!' + (match[4] || match[2]) + (match[5] || match[3]));
    if (!start || start.sheet !== e.sheet || start.row !== e.row || start.col !== e.col ||
        end.row !== e.row + rows - 1 || end.col !== e.col + cols - 1 ||
        response.updatedRows !== rows || response.updatedColumns !== cols ||
        response.updatedCells !== rows * cols) {
      throw RegistrationDiagnostics_error('WRITE_UNCERTAIN', 'Размер подтверждённой записи не совпадает с планом.');
    }
  });
  // При однозначном подтверждении повторное чтение данных не выполняется.
  return result;
}

/** Каноническое значение ячейки: пустая строка эквивалентна очищенной ячейке. */
function RegistrationRepository_enteredKey(entered) {
  if (!entered || entered.stringValue === '') return 'empty';
  return JSON.stringify(entered);
}

/** Возвращает вычисленное значение ячейки для плана реестров и склада. */
function RegistrationRepository_effectiveValue(cell) {
  const value = cell && (cell.effectiveValue || cell.userEnteredValue);
  if (!value) return '';
  if (Object.prototype.hasOwnProperty.call(value, 'numberValue')) return value.numberValue;
  if (Object.prototype.hasOwnProperty.call(value, 'boolValue')) return value.boolValue;
  if (Object.prototype.hasOwnProperty.call(value, 'stringValue')) return value.stringValue;
  return value.errorValue || '';
}

function RegistrationRepository_rawEntered(value) {
  if (value === '' || value === null) return null;
  if (typeof value === 'boolean') return { boolValue: value };
  if (typeof value === 'number') return { numberValue: value };
  return { stringValue: value };
}

/**
 * Читает прежнее значение из компактного буфера. Проверенный пустой APPEND
 * представлен признаком beforeEmpty; UPSERT/группы содержат точные снимки.
 * Отсутствующий снимок без такого признака считается ошибкой, а не пустотой.
 * @param {Object} edit Изменение с before либо проверенным beforeEmpty.
 * @param {number} row Индекс строки внутри диапазона.
 * @param {number} column Индекс столбца внутри диапазона.
 * @return {Object|null} Типизированное прежнее значение либо подтверждённая пустота.
 */
function RegistrationRepository_beforeEntered(edit, row, column) {
  if (edit.kind === 'APPEND' && edit.beforeEmpty === true) return null;
  if (!Array.isArray(edit.before) || !Array.isArray(edit.before[row]) ||
      column >= edit.before[row].length || edit.before[row][column] === undefined) {
    throw RegistrationDiagnostics_error('RECOVERY_BUFFER', 'Не хватает исходных значений для безопасного восстановления.');
  }
  return edit.before[row][column];
}

/**
 * Восстанавливает только ячейки, всё ещё содержащие новые значения этой операции.
 * Прежнее значение означает, что ячейка не менялась либо уже восстановлена.
 * Третье значение — конфликт: чужие изменения не перезаписываются.
 * Повтор с тем же буфером безопасен только пока этот буфер доступен в памяти.
 * @param {Object} plan Буфер с нужными userEnteredValue и признаками пустых APPEND.
 * @return {void} При успехе затронутые ячейки восстановлены.
 * @throws {Error} Конфликт либо отсутствие подтверждения восстановления.
 */
function RegistrationRepository_restore(plan) {
  const books = RegistrationRepository_groupEdits(plan.edits);
  const pending = [];
  // Сначала диагностируем ВСЕ книги; при конфликте ничего нового не перезаписываем.
  Object.keys(books).forEach(function(id) {
    const edits = books[id];
    const actual = RegistrationRepository_snapshot(id, edits.map(function(e) {
      return { sheet: e.sheet, row: e.row, col: e.col, values: e.values, allowAbsentRows: e.virtualBefore === true };
    }));
    const requests = [];
    edits.forEach(function(edit, i) {
      edit.values.forEach(function(row, r) {
        let runStart = -1, cells = [];
        // Соседние изменённые ячейки одной строки восстанавливаются одним запросом.
        // Промежутки и чужие значения никогда не включаются в очищаемый диапазон.
        function flushRun() {
          if (runStart < 0) return;
          requests.push({ updateCells: {
            start: { sheetId: actual[i].sheetId, rowIndex: edit.row - 1 + r,
              columnIndex: edit.col - 1 + runStart },
            rows: [{ values: cells }], fields: 'userEnteredValue'
          } });
          runStart = -1;
          cells = [];
        }
        row.forEach(function(value, c) {
          const now = RegistrationRepository_enteredKey(actual[i].before[r][c]);
          const previous = RegistrationRepository_beforeEntered(edit, r, c);
          const before = RegistrationRepository_enteredKey(previous);
          const proposed = RegistrationRepository_enteredKey(RegistrationRepository_rawEntered(value));
          if (now === before) { flushRun(); return; }
          if (now !== proposed) {
            throw RegistrationDiagnostics_error('RECOVERY_CONFLICT', 'Изменённая ячейка не соответствует плану восстановления.');
          }
          if (runStart < 0) runStart = c;
          cells.push(previous ? { userEnteredValue: previous } : {});
        });
        flushRun();
      });
    });
    if (requests.length) pending.push({ id: id, requests: requests });
  });
  pending.forEach(function(book) {
    const result = RegistrationRepository_sheetsApi(book.id, ':batchUpdate', { requests: book.requests });
    if (!result.replies || result.replies.length !== book.requests.length) {
      throw RegistrationDiagnostics_error('RECOVERY_UNCERTAIN', 'Не подтверждено полное восстановление.');
    }
  });
}

function RegistrationRepository_groupEdits(edits) {
  const books = Object.create(null);
  edits.forEach(function(e) { (books[e.spreadsheetId] || (books[e.spreadsheetId] = [])).push(e); });
  return books;
}
