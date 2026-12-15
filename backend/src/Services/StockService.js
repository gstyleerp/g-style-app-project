/**
 * Складской план Комплексной регистрации v1.2: ТЗ v1.1, §§3–9.
 * Чистый расчёт использует только уже переданные порталы и один снимок склада.
 * Тип операции определяет действие; ER/RDM задают только карты реквизитов.
 * По текущему поручению (§4.2, решение №115) операция находится в одном портале.
 * Существующие проверки operationId регистратора не заменяются.
 */

/** @param {*} value Наименование. @return {string} Нормализованный ключ без изменения ячейки. */
function StockService_name(value) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ').toLowerCase().replace(/ё/g, 'е');
}
function StockService_key(name, nr) { return JSON.stringify([StockService_name(name), typeof nr, nr]); }
function StockService_columns() {
  const result = {};
  Object.keys(CONFIG.REGISTRATION.STOCK.fields).forEach(function(key) {
    result[key] = RegistrationRepository_parseStart("'stock'!" + CONFIG.REGISTRATION.STOCK.fields[key]).col - 1;
  });
  return result;
}

/**
 * Десятичное округление до сотых без умножения дроби в двоичной арифметике.
 * @param {number} value Числовое значение Sheets. @return {number} Целое число сотых.
 * Значения с дополнительными знаками округляются по модулю до ближайшей сотой.
 */
function StockService_hundredths(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw RegistrationDiagnostics_error('STOCK_CALCULATION', CONFIG.REGISTRATION.STOCK.messages.CALCULATION);
  const match = String(Math.abs(value)).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  const digits = match[1] + (match[2] || '');
  const position = match[1].length + Number(match[3] || 0) + 2;
  const whole = position <= 0 ? '0' : (digits + '0'.repeat(Math.max(0, position - digits.length))).slice(0, position);
  const round = position < 0 ? 0 : Number(digits[position] || 0) >= 5 ? 1 : 0;
  const scaled = Number(whole) + round;
  if (!Number.isSafeInteger(scaled)) throw RegistrationDiagnostics_error('STOCK_CALCULATION', CONFIG.REGISTRATION.STOCK.messages.CALCULATION);
  return value < 0 ? -scaled : scaled;
}

/** Дата комментария из числового дня Sheets; A сохраняет числовую дату, B содержит ID записи. */
function StockService_dateLabel(serial) {
  const date = new Date(Math.floor(serial) * 86400000 - 2209161600000);
  function pad(value) { return String(value).padStart(2, '0'); }
  return pad(date.getUTCDate()) + '.' + pad(date.getUTCMonth() + 1) + '.' + date.getUTCFullYear();
}
function StockService_dateValid(value) {
  return typeof value === 'number' && Number.isFinite(value) &&
    Number.isFinite(new Date(value * 86400000 - 2209161600000).getTime());
}

/** Возвращает складской эффект типа операции для регистрации и удаления. */
function StockService_effect(value) {
  const type = String(value).trim();
  const effects = CONFIG.REGISTRATION.STOCK.effects;
  return Object.prototype.hasOwnProperty.call(effects, type) ? effects[type] : null;
}

/** @param {Object} plan План с payload.portals. @return {Array<Object>} Операции склада без повторного чтения. */
function StockService_operations(plan) {
  const operations = [], config = CONFIG.REGISTRATION.STOCK;
  Object.keys(config.sources).forEach(function(source) {
    const map = config.sources[source];
    ((plan.payload.portals || {})[source] || []).forEach(function(row) {
      const effect = StockService_effect(row[map.type]);
      if (!effect || effect === 'IGNORE') return;
      const operation = { source: source, effect: effect };
      Object.keys(map).forEach(function(key) { operation[key] = row[map[key]]; });
      operation.key = StockService_key(operation.name, operation.nr);
      const prefix = String(operation.id).match(/^(\d+)-/);
      operation.recordNumber = prefix ? Number(prefix[1]) : null;
      operations.push(operation);
    });
  });
  return operations;
}

/**
 * Строит план в RAM до первой записи. snapshot.rows содержит номер, values и entered.
 * @param {Array<Object>} operations Складские операции.
 * @param {Object} snapshot Снимок; новые строки не требуют обращения к API.
 * @param {Array<Object>} [previous] Прежние складские эффекты для дельты по ТЗ №54.
 * @return {Object} Адресные изменения, пригодные для общей компенсации.
 */
function StockService_buildPlan(operations, snapshot, previous) {
  const config = CONFIG.REGISTRATION.STOCK, columns = StockService_columns();
  const index = new Map(), groups = new Map(), errors = [], edits = [];
  function group(operation) {
    if (!groups.has(operation.key)) groups.set(operation.key, []);
    groups.get(operation.key).push(operation);
  }
  operations.forEach(group);
  if (previous) previous.forEach(function(operation) {
    // Старая выдача не меняла F/J. На той же позиции её реквизиты нужны только для сравнения комментария.
    if (operation.effect !== 'ISSUE' || groups.has(operation.key)) group(Object.assign({ reversing: true }, operation));
  });
  snapshot.rows.forEach(function(row) {
    if (RegistrationService_blank(row.values[columns.name])) return;
    const key = StockService_key(row.values[columns.name], row.values[columns.nr]);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(row);
  });
  let next = snapshot.nextRow;
  const sheet = RegistrationRepository_parseStart(config.timestampRange).sheet;
  function problem(reason, ops, details) {
    const detail = Object.assign({
      reason: reason, message: config.messages[reason], material: ops[0].name, nr: ops[0].nr,
      recordNumbers: ops.map(function(op) { return op.recordNumber; }).filter(function(n) { return n !== null; }),
      operationIds: ops.map(function(op) { return op.id; })
    }, details || {});
    if (previous) detail.editOperations = Array.from(new Set(ops.map(op => RegistrationService_editOperationLabel(op.source, op.id))));
    errors.push(detail);
  }
  function add(row, column, values, original) {
    const before = values.map(function(_, offset) { return original && original.entered[column + offset] || null; });
    if (values.every(function(value, offset) {
      return RegistrationRepository_enteredKey(RegistrationRepository_rawEntered(value)) === RegistrationRepository_enteredKey(before[offset]);
    })) return;
    edits.push({ registry: 'STOCK', kind: original ? 'STOCK_UPDATE' : 'APPEND',
      spreadsheetId: config.spreadsheetId, sheet: sheet, sheetId: snapshot.sheetId,
      row: row, col: column + 1, values: [values], before: [before], virtualBefore: row > snapshot.gridRows });
  }
  function comments(previous, ops) {
    const block = ops.filter(function(op) { return !RegistrationService_blank(op.comment); })
      .slice().sort(function(a, b) { return a.date - b.date; })
      .map(function(op) { return StockService_dateLabel(op.date) + ': ' + op.comment; });
    const old = RegistrationService_blank(previous) ? '' : String(previous);
    return old && block.length ? old + config.commentSeparator + block.join(config.commentSeparator) :
      old || block.join(config.commentSeparator);
  }
  function writePlacement(row, operation, original) {
    add(row, columns.zone, [operation.zone ?? '', operation.master ?? ''], original);
  }
  function appendReceipt(operation, purchased, spent, comment, placement, lastOperationId) {
    const row = next++;
    add(row, 0, [operation.date, lastOperationId, operation.name, operation.supplier ?? '', operation.nr, purchased]);
    add(row, 7, [operation.price ?? '', comment, spent]);
    writePlacement(row, placement);
  }
  groups.forEach(function(ops, key) {
    const existing = index.get(key) || [];
    if (previous) {
      StockService_editGroup(ops, existing, columns, { add, appendReceipt, comments, problem, writePlacement });
      return;
    }
    const lastOperationId = ops[ops.length - 1].id; // Порядок обработки сохраняется при группировке.
    const receipts = ops.filter(function(op) { return op.effect === 'RECEIPT'; });
    const expenses = ops.filter(function(op) { return op.effect === 'EXPENSE'; });
    const issues = ops.filter(function(op) { return op.effect === 'ISSUE'; });
    const invalidDates = ops.filter(function(op) { return !StockService_dateValid(op.date); });
    if (invalidDates.length) problem('DATE', invalidDates);
    if (existing.length > 1) problem('DUPLICATES', ops, { stockRows: existing.map(function(row) { return row.row; }) });
    if (receipts.length && existing.length) problem('EXISTS', receipts);
    if ((expenses.length || issues.length) && !existing.length) problem('MISSING', expenses.concat(issues));
    if (issues.length > 1) problem('MULTIPLE_ISSUES', issues);
    if (issues.length && expenses.length) problem('ISSUE_EXPENSE', expenses.concat(issues));
    // Исключённые проверки повторных оприходований внутри пакета не добавляются.
    if (!invalidDates.length && !existing.length) receipts.forEach(function(op) {
      let purchased;
      try {
        purchased = StockService_hundredths(op.quantity);
        if (purchased < 0) throw RegistrationDiagnostics_error('STOCK_CALCULATION', config.messages.CALCULATION);
      } catch (error) { problem('CALCULATION', [op]); return; }
      appendReceipt(op, purchased / 100, 0, comments('', [op]), op, lastOperationId);
    });
    if (invalidDates.length || existing.length !== 1 || receipts.length ||
        issues.length > 1 || issues.length && expenses.length) return;
    const original = existing[0], values = original.values, balance = values[columns.balance];
    if (typeof balance !== 'number' || !Number.isFinite(balance)) {
      problem('BALANCE', ops, { stockRows: [original.row] }); return;
    }
    try {
      const remaining = StockService_hundredths(balance);
      if (remaining < 0) {
        problem('INSUFFICIENT', ops, { currentBalance: balance, totalExpense: 0, calculatedBalance: remaining / 100 }); return;
      }
      const consumed = expenses.reduce(function(total, op) { return total + StockService_hundredths(op.quantity); }, 0);
      if (!Number.isSafeInteger(consumed) || consumed < 0 ||
          expenses.some(function(op) { return op.quantity < 0; })) throw RegistrationDiagnostics_error('STOCK_CALCULATION', config.messages.CALCULATION);
      if (consumed > remaining && expenses.length) {
        problem('INSUFFICIENT', expenses, { currentBalance: balance, totalExpense: consumed / 100,
          calculatedBalance: (remaining - consumed) / 100 }); return;
      }
      if (issues.length && StockService_hundredths(issues[0].quantity) !== remaining) {
        problem('ISSUE_QUANTITY', issues, { currentBalance: balance, quantity: issues[0].quantity }); return;
      }
      add(original.row, columns.lastOperationId, [lastOperationId], original);
      const comment = comments(values[columns.comment], ops);
      if (expenses.length) {
        const spent = RegistrationService_blank(values[columns.spent]) ? 0 : values[columns.spent];
        const nextSpent = StockService_hundredths(spent) + consumed;
        if (!Number.isSafeInteger(nextSpent)) throw RegistrationDiagnostics_error('STOCK_CALCULATION', config.messages.CALCULATION);
        add(original.row, columns.comment, [comment, nextSpent / 100], original);
      } else {
        add(original.row, columns.comment, [comment], original);
        writePlacement(original.row, issues[0], original);
      }
    } catch (error) {
      if (error.code !== 'STOCK_CALCULATION') throw error;
      problem('CALCULATION', ops);
    }
  });
  if (errors.length) {
    const error = RegistrationDiagnostics_error('STOCK_VALIDATION', config.messages.validation);
    error.details = errors;
    if (previous) error.registrationEditStockReasons = errors.map(detail => ({
      reason: detail.reason, operations: detail.editOperations }));
    throw error;
  }
  const requiredRows = edits.reduce(function(last, edit) { return Math.max(last, edit.row); }, snapshot.gridRows);
  return { edits: edits, snapshot: snapshot, requiredRows: requiredRows, attempted: false,
    growth: Math.ceil(Math.max(0, requiredRows - snapshot.gridRows) / config.reserveRows) * config.reserveRows };
}

/**
 * Применяет итоговую дельту по одной складской позиции в целых сотых (ТЗ №54).
 * @param {Object[]} ops Новые операции и прежние количественные эффекты с признаком reversing.
 * @param {Object[]} existing Строки склада для ключа материала.
 * @param {Object} columns Индексы полей склада.
 * @param {Object} write Общие средства адресного плана и диагностики.
 * @return {void}
 */
function StockService_editGroup(ops, existing, columns, write) {
  const active = ops.filter(op => !op.reversing);
  const old = ops.filter(op => op.reversing);
  const receipts = active.filter(op => op.effect === 'RECEIPT');
  const expenses = active.filter(op => op.effect === 'EXPENSE');
  const issues = active.filter(op => op.effect === 'ISSUE');
  const invalidDates = active.filter(op => !StockService_dateValid(op.date));
  if (invalidDates.length) return write.problem('DATE', invalidDates);
  if (!StockService_name(ops[0].name) || !['string', 'number'].includes(typeof ops[0].nr)) {
    return write.problem('MISSING', ops);
  }
  if (existing.length > 1) return write.problem('DUPLICATES', ops, { stockRows: existing.map(row => row.row) });
  if (issues.length > 1) return write.problem('MULTIPLE_ISSUES', issues);
  if (issues.length && expenses.length) return write.problem('ISSUE_EXPENSE', expenses.concat(issues));

  const original = existing[0], receipt = receipts[0], issue = issues[0];
  if (!original && (!receipt || old.length)) return write.problem('MISSING', ops);
  const values = original ? original.values : [];
  const readQuantity = value => RegistrationService_blank(value) ? 0 : StockService_hundredths(value);
  const sum = function(items) {
    return items.reduce(function(total, op) {
      const amount = StockService_hundredths(op.quantity);
      if (op.quantity < 0 || !Number.isSafeInteger(total + amount)) throw RegistrationDiagnostics_error('STOCK_CALCULATION', 'Некорректное количество.');
      return total + amount;
    }, 0);
  };
  try {
    const beforePurchased = readQuantity(values[columns.purchased]);
    const beforeSpent = readQuantity(values[columns.spent]);
    const purchasedWithoutOld = beforePurchased - sum(old.filter(op => op.effect === 'RECEIPT'));
    const spentWithoutOld = beforeSpent - sum(old.filter(op => op.effect === 'EXPENSE'));
    if (purchasedWithoutOld < 0 || spentWithoutOld < 0) return write.problem('OLD_QUANTITY', ops);
    if (receipts.length > 1 || receipt && purchasedWithoutOld > 0) return write.problem('EXISTS', receipts);
    const purchased = purchasedWithoutOld + sum(receipts);
    const spent = spentWithoutOld + sum(expenses);
    const balance = purchased - spent;
    if (![purchased, spent, balance].every(Number.isSafeInteger)) return write.problem('CALCULATION', ops);
    const currentBalance = (beforePurchased - beforeSpent) / 100;
    if (balance < 0) return write.problem('INSUFFICIENT', ops, { currentBalance, calculatedBalance: balance / 100 });
    if (purchased < 0 || spent < 0) return write.problem('CALCULATION', ops);
    if (issue && sum(issues) !== balance) return write.problem('ISSUE_QUANTITY', issues, {
      currentBalance: balance / 100, quantity: issue.quantity
    });
    if (original && (purchased !== beforePurchased && original.entered[columns.purchased]?.formulaValue ||
        spent !== beforeSpent && original.entered[columns.spent]?.formulaValue)) return write.problem('CALCULATION', ops);

    // Сохраняем старый текст. Не добавляем повторно тот же комментарий операции на той же позиции.
    const comments = active.filter(op => !old.some(prev => String(prev.id) === String(op.id) &&
      prev.date === op.date && prev.comment === op.comment));
    const comment = write.comments(values[columns.comment], comments);
    const lastOperation = active[active.length - 1]; // Отмена старого движения не участвует в выборе ID.
    if (!original) {
      write.appendReceipt(receipt, purchased / 100, spent / 100, comment, issue || receipt, lastOperation.id);
      return;
    }
    if (purchased !== beforePurchased) write.add(original.row, columns.purchased, [purchased / 100], original);
    if (spent !== beforeSpent) write.add(original.row, columns.spent, [spent / 100], original);
    if (!active.length) return; // Старая позиция остаётся в таблице даже при F = J = 0.
    write.add(original.row, columns.lastOperationId, [lastOperation.id], original);
    if (comments.some(op => !RegistrationService_blank(op.comment))) write.add(original.row, columns.comment, [comment], original);
    if (receipt) {
      write.add(original.row, columns.receiptDate, [receipt.date], original);
      write.add(original.row, columns.supplier, [receipt.supplier ?? ''], original);
      write.add(original.row, columns.price, [receipt.price ?? ''], original);
    }
    const placement = issue || (receipt && !old.length && beforePurchased === 0 ? receipt : null);
    if (placement) write.writePlacement(original.row, placement, original); // Без восстановления размещения из истории.
  } catch (error) {
    if (error.code !== 'STOCK_CALCULATION') throw error;
    write.problem('CALCULATION', ops);
  }
}

/** Точка подключения контроля: нет операций — нет чтений склада. */
function StockService_control(plan) {
  const operations = StockService_operations(plan);
  const previous = plan.previousPortals && StockService_operations({ payload: { portals: plan.previousPortals } });
  plan.stock = operations.length || (previous && previous.some(op => op.effect !== 'ISSUE')) ?
    StockService_buildPlan(operations, StockRepository_read(), previous) : { edits: [], attempted: false };
}

/** Системная метка как числовое локальное время Sheets, явно по Europe/Chisinau. */
function StockService_timestamp() {
  const parts = Utilities.formatDate(new Date(), CONFIG.REGISTRATION.STOCK.timeZone, 'yyyy-MM-dd-HH-mm-ss')
    .split('-').map(Number);
  return Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]) / 86400000 + 25569;
}

/**
 * Обязательная складская запись после реестров; ошибка входит в общую компенсацию.
 * Новые резервные строки при компенсации не удаляются. Формулы никогда не записываются.
 * @param {Object} plan Общий RAM-план. @return {void}
 */
function StockService_update(plan) {
  const stock = plan.stock, config = CONFIG.REGISTRATION.STOCK;
  if (!stock || !stock.edits.length) return;
  const timestamp = RegistrationRepository_parseStart(config.timestampRange);
  const stamp = { registry: 'STOCK', kind: 'STOCK_UPDATE', spreadsheetId: config.spreadsheetId,
    sheet: timestamp.sheet, sheetId: stock.snapshot.sheetId, row: timestamp.row, col: timestamp.col,
    values: [[StockService_timestamp()]], before: [[stock.snapshot.timestampEntered]] };
  stock.edits.push(stamp);
  // В общий откат попадают только изменения склада, чья запись уже началась.
  stock.attempted = true;
  Array.prototype.push.apply(plan.edits, stock.edits);
  StockRepository_write(stock);
}
