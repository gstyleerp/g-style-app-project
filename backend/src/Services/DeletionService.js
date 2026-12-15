/**
 * Подготовка адресной обратной корректировки склада по задачам №47–48.
 * Использует механизм классификации, ключа и округления из складского №13.
 */

/** Строка, уже исключённая из складского движения логическим удалением или переносом. */
function DeletionService_inactiveStatus(status) {
  return status === CONFIG.REGISTRATION.DELETE.deleted || status === CONFIG.REGISTRATION.SERVER.movedStatus;
}

/** Уникальный ключ записи реестра. Совпадающие ID ЕР и РДМ учитываются отдельно. */
function DeletionService_recordKey(code, id) {
  return JSON.stringify([code, id]);
}

/**
 * Планирует адресную отмену складских эффектов зарегистрированных операций.
 * @param {Object[]} records Проверенные записи, для которых допустима смена статуса.
 * @param {?Object} stock Снимок листа из StockRepository_read().
 * @param {?Map<string, Object[]>} history Действующие движения по ключу материала.
 * @returns {{eligible:Object[], rejected:Object[], adjustments:Object[]}} План без записи.
 */
function DeletionService_stockPlan(records, stock, history) {
  const eligible = [];
  const rejected = [];
  const groups = new Map();
  for (const record of records) {
    const effect = StockService_effect(record.type);
    if (!effect || effect === 'IGNORE') {
      eligible.push(record);
      continue;
    }
    let quantity;
    try {
      if (!Number.isFinite(record.quantity) || record.quantity < 0) throw Error('Некорректное количество.');
      quantity = StockService_hundredths(record.quantity);
    } catch (error) {
      rejected.push({ record, reason: 'QUANTITY' });
      continue;
    }
    if (effect === 'EXPENSE' && quantity === 0) { // При регистрации это движение не изменило J.
      eligible.push(record);
      continue;
    }
    if (!StockService_name(record.name) || !['string', 'number'].includes(typeof record.nr)) {
      rejected.push({ record, reason: 'MISSING_MATERIAL' });
      continue;
    }
    const stockKey = StockService_key(record.name, record.nr);
    if (!groups.has(stockKey)) groups.set(stockKey, []);
    groups.get(stockKey).push({ record, effect, quantity });
  }
  const adjustments = [];
  if (!groups.size) return { eligible, rejected, adjustments };
  const columns = StockService_columns();
  const positions = new Map();
  for (const row of stock?.rows || []) {
    const name = row.values[columns.name];
    if (!StockService_name(name)) continue;
    const key = StockService_key(name, row.values[columns.nr]);
    if (!groups.has(key)) continue;
    positions.set(key, positions.has(key) ? null : row); // null обозначает неоднозначный складской ключ.
  }
  for (const [key, selected] of groups) {
    const row = positions.get(key);
    if (!row) {
      const reason = !stock ? 'STOCK_READ' : row === null ? 'DUPLICATE_MATERIAL' : 'MISSING_MATERIAL';
      selected.forEach(({ record }) => rejected.push({ record, reason }));
      continue;
    }
    const identity = { row: row.row, name: row.values[columns.name], nr: row.values[columns.nr],
      purchased: row.values[columns.purchased], used: row.values[columns.spent] };
    const expenses = selected.filter(item => item.effect === 'EXPENSE');
    if (expenses.length) {
      let spent, bought;
      try {
        spent = StockService_hundredths(row.values[columns.spent]);
        bought = StockService_hundredths(row.values[columns.purchased]);
      } catch (error) {}
      const total = expenses.reduce((sum, item) => sum + item.quantity, 0);
      if (Number.isSafeInteger(spent) && Number.isSafeInteger(bought) &&
          Number.isSafeInteger(total) && total <= spent && spent <= bought &&
          !row.entered[columns.spent]?.formulaValue) {
        adjustments.push({ ...identity, field: 'spent', before: row.values[columns.spent], spent,
          entries: expenses.map(({ record, quantity }) => ({ code: record.code, id: record.id, quantity })) });
        eligible.push(...expenses.map(item => item.record));
      } else expenses.forEach(({ record }) => rejected.push({ record, reason: 'INVALID_BALANCE' }));
    }
    for (const entry of selected.filter(item => item.effect !== 'EXPENSE')) {
      const { record, effect, quantity } = entry;
      const same = movement => movement.code === record.code && movement.id === record.id;
      const all = history?.get(key) || [];
      const current = all.filter(same);
      if (current.length !== 1 || current[0].effect !== effect || current[0].date !== record.date) {
        rejected.push({ record, reason: 'UNCONFIRMED_HISTORY' });
        continue;
      }
      const other = all.filter(movement => !same(movement));
      const fields = {};
      let applied;
      if (effect === 'RECEIPT') {
        if (other.length || row.values[columns.spent] !== 0) {
          rejected.push({ record, reason: 'DEPENDENT_OPERATION' });
          continue;
        }
        const bought = row.values[columns.purchased];
        let applied;
        try { applied = StockService_hundredths(bought); } catch (error) {}
        if (bought < 0 || applied !== quantity ||
            row.entered[columns.purchased]?.formulaValue) {
          rejected.push({ record, reason: 'INVALID_BALANCE' });
          continue;
        }
        fields.purchased = 0; // Регистрация оприходования создаёт исходное количество F.
      } else {
        const placements = other.filter(movement => movement.effect === 'ISSUE' || movement.effect === 'RECEIPT');
        if (!Number.isFinite(record.date) || placements.some(movement => !Number.isFinite(movement.date))) {
          rejected.push({ record, reason: 'UNCONFIRMED_HISTORY' });
          continue;
        }
        if (placements.some(movement => movement.date >= record.date)) {
          rejected.push({ record, reason: 'DEPENDENT_OPERATION' });
          continue;
        }
        const lastDate = placements.reduce((latest, movement) => Math.max(latest, movement.date), -Infinity);
        const last = placements.filter(movement => movement.date === lastDate);
        const previous = last.length === 1 ? last[0].placement : null;
        applied = current[0].placement;
        if (!previous || !applied ||
            ['zone', 'master'].some(field => typeof previous[field] !== 'string' ||
              typeof applied[field] !== 'string' ||
              applied[field] !== row.values[columns[field]] || row.entered[columns[field]]?.formulaValue)) {
          rejected.push({ record, reason: 'UNCONFIRMED_ISSUE' });
          continue;
        }
        Object.assign(fields, previous);
      }
      for (const [field, after] of Object.entries(fields)) {
        const before = row.values[columns[field]];
        if (before !== after) adjustments.push({ ...identity, field, before, after,
          entries: [{ code: record.code, id: record.id }] });
      }
      eligible.push(applied ? { ...record, placement: applied } : record);
    }
  }
  return { eligible, rejected, adjustments };
}

/**
 * Возвращает абсолютные значения для подтверждённого подмножества операций.
 * Исходная величина J фиксируется один раз на весь пакет. Повтор расчёта
 * после сбоя не использует уже откорректированное значение.
 * @param {Object[]} adjustments План из DeletionService_stockPlan().
 * @param {Set<string>} accepted Уникальные ключи записей, применимых к текущей записи.
 * @returns {Object[]} Складские ячейки с исходным и целевым значениями.
 */
function DeletionService_stockTargets(adjustments, accepted) {
  return adjustments.flatMap(adjustment => {
    const items = adjustment.entries.filter(item => accepted.has(DeletionService_recordKey(item.code, item.id)));
    if (!items.length) return [];
    const { row, field, name, nr, before, purchased, used } = adjustment;
    const after = field === 'spent'
      ? (adjustment.spent - items.reduce((sum, item) => sum + item.quantity, 0)) / 100 : adjustment.after;
    return [{ row, field, name, nr, before, after, purchased, used }];
  });
}

/** Возвращает сопоставимый ID так же, как сервер отчёта. */
function DeletionService_id(value) {
  if (typeof value === 'string') return value.trim() ? value : null;
  return Number.isFinite(value) ? String(value) : null;
}

/** Извлекает из URL G3/G4 идентификатор книги. Параметры и фрагмент не используются. */
function DeletionService_spreadsheetId(url) {
  const match = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)(?:\/edit)?\/?(?:\?[^#]*)?(?:#.*)?$/
    .exec(typeof url === 'string' ? url.trim() : '');
  if (!match) throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Некорректный URL реестра.');
  return match[1];
}

/** Проверяет серверный запрос до чтения и записи Google Таблиц. */
function DeletionService_request(payload, properties) {
  const config = CONFIG.REGISTRATION.DELETE;
  const monitor = typeof payload?.source === 'string' &&
    Object.prototype.hasOwnProperty.call(config.monitors, payload.source) && config.monitors[payload.source];
  const expected = monitor && properties[monitor.tokenProperty];
  if (!expected || typeof payload.monitorToken !== 'string' || payload.monitorToken !== expected ||
      payload.monitorSpreadsheetId !== monitor.id) {
    throw RegistrationDiagnostics_error('DELETE_MONITOR', 'Монитор не авторизован для удаления.');
  }
  if (!RegistrationDiagnostics_validRequestId(payload.requestId) ||
      !payload.selected || typeof payload.selected !== 'object' || Array.isArray(payload.selected) ||
      Object.keys(payload).length !== 5 || RegistrationRequestService_bytes(JSON.stringify(payload)) > CONFIG.REGISTRATION.REQUEST.maxPacketBytes) {
    throw RegistrationDiagnostics_error('DELETE_REQUEST', 'Недопустимый пакет удаления.');
  }
  const selection = {};
  for (const [code, ids] of Object.entries(payload.selected)) {
    if (!monitor.registries.includes(code) || !Array.isArray(ids) ||
        !ids.length || ids.some(id => typeof id !== 'string' || !id.trim())) {
      throw RegistrationDiagnostics_error('DELETE_REQUEST', 'Неверный набор выбранных записей.');
    }
    selection[code] = [...new Set(ids)].sort();
  }
  if (!Object.keys(selection).length) throw RegistrationDiagnostics_error('DELETE_REQUEST', 'Пустой набор выбранных записей.');
  return Object.fromEntries(Object.keys(config.sourceFields).filter(code => selection[code])
    .map(code => [code, selection[code]]));
}

/** Читает историю только для ключей, которым требуется отмена оприходования или выдачи. */
function DeletionService_history(manifest, urls, layouts, keys, withPlacement) {
  const config = CONFIG.REGISTRATION.DELETE, history = new Map();
  for (const [i, code] of Object.keys(config.sourceFields).entries()) {
    const layout = layouts[code] || DeletionRepository_layout(code, DeletionService_spreadsheetId(urls[i]?.[0]), manifest?.registries?.[code]);
    for (const rows of DeletionRepository_read(layout, null, keys, withPlacement).values()) {
      for (const record of rows) {
        if (DeletionService_inactiveStatus(record.status)) continue; // После переноса склад учитывает только действующую запись.
        const key = StockService_key(record.name, record.nr);
        if (!keys.has(key)) continue;
        const effect = StockService_effect(record.type);
        if (!effect || effect === 'IGNORE') continue;
        if (!history.has(key)) history.set(key, []);
        history.get(key).push({ code, id: record.id, date: record.date, effect, placement: record.placement });
      }
    }
  }
  return history;
}

/** Read the published registry schema, never accepting destination addresses from the Monitor. */
function DeletionService_routes() {
  const config = CONFIG.REGISTRATION.DELETE;
  const [urls, schema] = RegistrationRepository_values(CONFIG.SPREADSHEET.ID, [config.urls, config.manifest]);
  return { urls, manifest: JSON.parse(schema[0]?.[0] || 'null') };
}

/** Готовит выбранные записи, причины отказов и складские значения до первой записи. */
function DeletionService_prepare(selection) {
  const config = CONFIG.REGISTRATION.DELETE;
  const issues = [], already = [], candidates = [], layouts = {};
  const keys = Object.keys(config.sourceFields).filter(code => selection[code]);
  const { urls, manifest } = DeletionService_routes();
  const spreadsheetIds = {};
  for (const code of keys) {
    try { spreadsheetIds[code] = DeletionService_spreadsheetId(urls[code === 'ЕР' ? 0 : 1]?.[0]); }
    catch (error) {
      for (const id of selection[code]) issues.push({ code, id, kind: 'technical' });
    }
  }
  if (spreadsheetIds.ЕР && spreadsheetIds.ЕР === spreadsheetIds.РДМ) {
    throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Проверьте отдельные книги ЕР и РДМ.');
  }
  for (const code of keys) {
    if (!spreadsheetIds[code]) continue;
    try {
      const layout = DeletionRepository_layout(code, spreadsheetIds[code], manifest?.registries?.[code]);
      if (code === 'ЕР' && layout.spreadsheetId !== CONFIG.REGISTRATION.STOCK.spreadsheetId) {
        throw RegistrationDiagnostics_error('DELETE_SOURCE', 'Книга ЕР расходится с настройкой склада.');
      }
      const found = DeletionRepository_read(layout, selection[code]);
      layouts[code] = layout;
      for (const id of selection[code]) {
        const rows = found.get(id);
        if (!rows) issues.push({ code, id, kind: 'missing' });
        else if (rows.length > 1) issues.push({ code, id, kind: 'duplicate', rows: rows.map(r => r.row) });
        else if (rows[0].status === config.protectedStatus) issues.push({ code, id, kind: 'protected' });
        else if (DeletionService_inactiveStatus(rows[0].status)) already.push({ code, id });
        else candidates.push({ code, ...rows[0] });
      }
    } catch (error) {
      for (const id of selection[code]) issues.push({ code, id, kind: 'technical' });
    }
  }
  const historyKeys = new Set();
  let needsStock = false, needsPlacement = false;
  for (const record of candidates) {
    if (!Number.isFinite(record.quantity) || record.quantity < 0) continue;
    const effect = StockService_effect(record.type);
    if (effect === 'RECEIPT' || effect === 'ISSUE') {
      historyKeys.add(StockService_key(record.name, record.nr));
      needsStock = true;
      if (effect === 'ISSUE') needsPlacement = true;
    } else if (effect === 'EXPENSE' && record.quantity > 0) needsStock = true;
  }
  let stock, history;
  try { if (needsStock) stock = StockRepository_read(); } catch (error) {}
  try { if (stock && historyKeys.size) history = DeletionService_history(manifest, urls, layouts, historyKeys, needsPlacement); } catch (error) {}
  const plan = DeletionService_stockPlan(candidates, stock, history);
  for (const { record, reason } of plan.rejected) {
    issues.push({ code: record.code, id: record.id, kind: 'stock', reason });
  }
  return { issues, already, layouts, candidates: plan.eligible, adjustments: plan.adjustments,
    stockSheetId: stock?.sheetId, timestampBefore: stock?.timestampEntered,
    timestampAfter: plan.adjustments.length ? StockService_timestamp() : undefined };
}

/** Сохраняет только незавершённый пакет, используя существующее разбиение данных восстановления. */
function DeletionService_save(props, all, plan, origin, fingerprint, requestId) {
  const config = CONFIG.REGISTRATION.DELETE;
  const text = JSON.stringify(plan);
  const parts = RecoveryService_parts(text);
  const prefix = config.partPrefix;
  const chunks = Object.fromEntries(parts.map((part, index) => [prefix + index, part]));
  const state = { origin, fingerprint, requestId, parts: parts.length,
    hash: RegistrationRequestService_hash(JSON.parse(text)), step: 'RDM', waitUntil: 0, rdm: false, er: false };
  const marker = JSON.stringify(state);
  if (RegistrationRequestService_bytes(JSON.stringify({ ...all, ...chunks, [config.pendingKey]: marker })) >
      CONFIG.REGISTRATION.REQUEST.maxStoreBytes) {
    throw RegistrationDiagnostics_error('DELETE_SIZE', 'Пакет превышает вместимость безопасного восстановления.');
  }
  props.setProperties(chunks, false);
  props.setProperty(config.pendingKey, marker); // Маркер готового плана устанавливается до первой записи.
  return state;
}

/** Проверяет целостность сохранённого плана перед чтением либо продолжением записи. */
function DeletionService_load(properties, state) {
  if (!Number.isSafeInteger(state.parts) || state.parts <= 0 ||
      !['RDM', 'ER', 'RESTORE_RDM', 'ER_STATUS', 'DONE'].includes(state.step)) {
    throw RegistrationDiagnostics_error('DELETE_PENDING', 'Повреждено состояние восстановления удаления.');
  }
  let text = '';
  for (let i = 0; i < state.parts; i++) {
    const part = properties[CONFIG.REGISTRATION.DELETE.partPrefix + i];
    if (typeof part !== 'string') throw RegistrationDiagnostics_error('DELETE_PENDING', 'Неполный план восстановления.');
    text += part;
  }
  const plan = JSON.parse(text);
  if (RegistrationRequestService_hash(plan) !== state.hash) throw RegistrationDiagnostics_error('DELETE_PENDING', 'План восстановления не подтверждён.');
  return plan;
}

/** Удаляет служебные части завершённого пакета. Очистка чужих свойств исключена. */
function DeletionService_removeParts(props, properties) {
  for (const name of Object.keys(properties)) {
    if (name.startsWith(CONFIG.REGISTRATION.DELETE.partPrefix)) props.deleteProperty(name);
  }
}

/** Строит статусные изменения и снимок реквизитов, которые защищают адрес записи. */
function DeletionService_statusEdits(records, layout, reverse) {
  return records.map(record => {
    const columns = [layout.idColumn, ...layout.sourceColumns];
    const values = [record.rawId, record.type, record.name, record.nr, record.quantity, record.date];
    if (record.placement && layout.placementColumns) {
      const [zone, master] = layout.placementColumns;
      columns.push(zone);
      values.push(record.placement.zone);
      if (master) {
        columns.push(master);
        values.push(record.placement.master);
      }
    }
    const old = RegistrationRepository_rawEntered(record.status);
    const deleted = RegistrationRepository_rawEntered(CONFIG.REGISTRATION.DELETE.deleted);
    return {
      sheet: layout.sheet, sheetId: layout.sheetId, row: record.row, col: layout.statusColumn,
      before: reverse ? deleted : old, after: reverse ? old : deleted,
      guards: [...columns.map((col, index) => ({ col, value: RegistrationRepository_rawEntered(values[index]) })),
        { row: layout.headerRow, col: layout.idColumn, value: RegistrationRepository_rawEntered(CONFIG.REGISTRATION.DELETE.idHeader) },
        { row: layout.headerRow, col: layout.statusColumn, value: RegistrationRepository_rawEntered(CONFIG.REGISTRATION.DELETE.statusHeader) }]
    };
  });
}

/** Строит абсолютные адресные изменения склада и общую метку A1. */
function DeletionService_stockEdits(plan, records) {
  const keys = new Set(records.map(record => DeletionService_recordKey(record.code, record.id)));
  const targets = DeletionService_stockTargets(plan.adjustments, keys);
  if (!targets.length) return [];
  const columns = StockService_columns();
  const timestamp = RegistrationRepository_parseStart(CONFIG.REGISTRATION.STOCK.timestampRange);
  const edits = targets.map(target => {
    const guards = [{ col: columns.name + 1, value: RegistrationRepository_rawEntered(target.name) },
      { col: columns.nr + 1, value: RegistrationRepository_rawEntered(target.nr) }];
    if (target.field === 'spent') guards.push({ col: columns.purchased + 1, value: RegistrationRepository_rawEntered(target.purchased) });
    if (target.field === 'purchased') guards.push({ col: columns.spent + 1, value: RegistrationRepository_rawEntered(target.used) });
    return { sheet: timestamp.sheet, sheetId: plan.stockSheetId, row: target.row, col: columns[target.field] + 1,
      before: RegistrationRepository_rawEntered(target.before), after: RegistrationRepository_rawEntered(target.after), guards };
  });
  const before = plan.timestampBefore || null, after = RegistrationRepository_rawEntered(plan.timestampAfter);
  if (RegistrationRepository_enteredKey(before) !== RegistrationRepository_enteredKey(after)) edits.push({
    sheet: timestamp.sheet, sheetId: plan.stockSheetId, row: timestamp.row, col: timestamp.col,
    before, after, guards: []
  });
  return edits;
}

/** Возвращает подтверждённый исход шага или сохраняет его для безопасного восстановления. */
function DeletionService_step(props, state, book, edits, restoring = false) {
  if (!edits.length) return 'applied';
  const config = CONFIG.REGISTRATION.DELETE;
  const actual = DeletionRepository_compare(book, edits);
  if (actual === 'after') return state.waitUntil || restoring ? 'applied' : 'rejected';
  if (actual !== 'before') return state.waitUntil ? 'pending' : 'rejected';
  if (state.waitUntil > Date.now()) return 'pending';
  state.waitUntil = Date.now() + config.writeBudgetMs;
  props.setProperty(config.pendingKey, JSON.stringify(state)); // Намерение до API-запроса переживает остановку GAS.
  try { DeletionRepository_write(book, edits); }
  catch (error) {
    if (error.code === 'SHEETS_API' && /^Ошибка Sheets API: HTTP (400|401|403|404|429)$/.test(error.message)) {
      return 'rejected';
    }
    try { if (DeletionRepository_compare(book, edits) === 'after') return 'applied'; } catch (readError) {}
    return 'pending';
  }
  return 'applied';
}

/** Собирает ключи записей, для которых план меняет хотя бы одну складскую ячейку. */
function DeletionService_dependentKeys(plan) {
  return new Set(plan.adjustments.flatMap(change => change.entries)
    .map(entry => DeletionService_recordKey(entry.code, entry.id)));
}

/** Завершает обе книги. После отказа склада восстанавливает РДМ и применяет независимые статусы ЕР. */
function DeletionService_run(props, state, plan) {
  const config = CONFIG.REGISTRATION.DELETE;
  const er = plan.candidates.filter(x => x.code === 'ЕР'), rdm = plan.candidates.filter(x => x.code === 'РДМ');
  const dependent = DeletionService_dependentKeys(plan);
  const rdmStock = rdm.filter(record => dependent.has(DeletionService_recordKey(record.code, record.id)));
  const erIndependent = er.filter(record => !dependent.has(DeletionService_recordKey(record.code, record.id)));
  const rdmBook = plan.layouts.РДМ?.spreadsheetId;
  while (state.step !== 'DONE') {
    let result;
    switch (state.step) {
      case 'RDM':
        result = DeletionService_step(props, state, rdmBook, DeletionService_statusEdits(rdm, plan.layouts.РДМ, false));
        if (result === 'pending') return false;
        state.rdm = result === 'applied';
        state.step = 'ER';
        break;
      case 'ER': {
        const stock = DeletionService_stockEdits(plan, state.rdm ? [...er, ...rdmStock] : er);
        const edits = [...DeletionService_statusEdits(er, plan.layouts.ЕР, false), ...stock];
        result = DeletionService_step(props, state, CONFIG.REGISTRATION.STOCK.spreadsheetId, edits);
        if (result === 'pending') return false;
        state.er = result === 'applied';
        state.afterRestore = !state.er && stock.length && erIndependent.length ? 'ER_STATUS' : 'DONE';
        state.step = !state.er && state.rdm && rdmStock.length ? 'RESTORE_RDM' : state.afterRestore;
        break;
      }
      case 'RESTORE_RDM':
        result = DeletionService_step(props, state, rdmBook, DeletionService_statusEdits(rdmStock, plan.layouts.РДМ, true), true);
        if (result !== 'applied') {
          if (result === 'rejected') {
            state.waitUntil = 0;
            props.setProperty(config.pendingKey, JSON.stringify(state));
          }
          return false;
        }
        state.rdmRestored = true;
        state.step = state.afterRestore || 'DONE';
        break;
      case 'ER_STATUS':
        result = DeletionService_step(props, state, CONFIG.REGISTRATION.STOCK.spreadsheetId,
          DeletionService_statusEdits(erIndependent, plan.layouts.ЕР, false));
        if (result === 'pending') return false;
        state.erIndependent = result === 'applied';
        state.step = 'DONE';
        break;
    }
    state.waitUntil = 0;
    props.setProperty(config.pendingKey, JSON.stringify(state));
  }
  return true;
}

/** Формирует по одному результату на пару «реестр + ID». */
function DeletionService_result(plan, state) {
  const dependent = DeletionService_dependentKeys(plan);
  const results = [
    ...plan.issues,
    ...plan.already.map(record => ({ ...record, kind: 'alreadyDeleted' })),
    ...plan.candidates.map(({ code, id }) => {
      const needsStock = dependent.has(DeletionService_recordKey(code, id));
      const deleted = code === 'ЕР' ? state.er || state.erIndependent && !needsStock :
        state.rdm && !(state.rdmRestored && needsStock);
      return { code, id, kind: deleted ? 'deleted' : 'technical' };
    })
  ];
  return { status: 'success', results, requestId: state.requestId };
}

/** Завершает и снимает сохранённое состояние только после проверки всех шагов. */
function DeletionService_resume(props, all, state) {
  const plan = DeletionService_load(all, state);
  if (!DeletionService_run(props, state, plan)) return null;
  const result = DeletionService_result(plan, state);
  props.deleteProperty(CONFIG.REGISTRATION.DELETE.pendingKey);
  DeletionService_removeParts(props, all);
  return result;
}

/**
 * Общая серверная точка удаления для разрешённых Мониторов.
 * Возвращает итог по ID или сохранённое состояние ожидания. Применяет тот же
 * ScriptLock, что и регистрация. Поздний ответ Sheets API сверяется по данным.
 */
function DeletionService_execute(payload) {
  const props = PropertiesService.getScriptProperties(), config = CONFIG.REGISTRATION.DELETE;
  const select = DeletionService_request(payload, props.getProperties());
  const fingerprint = RegistrationRequestService_hash([payload.source, select]);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.REGISTRATION.SERVER.lockTimeoutMs)) return { status: 'error', code: 'DELETE_BUSY' };
  try {
    let all = props.getProperties();
    DeletionService_request(payload, all);
    if (all[config.pendingKey]) {
      const previous = JSON.parse(all[config.pendingKey]);
      if (previous.origin !== payload.source) return { status: 'error', code: 'DELETE_PENDING' };
      const recovered = DeletionService_resume(props, all, previous);
      if (!recovered) return { status: 'error', code: 'DELETE_PENDING' };
      if (previous.fingerprint === fingerprint) return { ...recovered, requestId: payload.requestId };
      all = props.getProperties();
    }
    if (RecoveryService_blocked(all) || RegistrationRequestService_records(all).some(item => item.record.state === 'WRITING')) {
      return { status: 'error', code: 'DELETE_PENDING' };
    }
    DeletionService_removeParts(props, all);
    const plan = DeletionService_prepare(select);
    if (!plan.candidates.length) return DeletionService_result(plan, { requestId: payload.requestId });
    const state = DeletionService_save(props, props.getProperties(), plan, payload.source, fingerprint, payload.requestId);
    if (!DeletionService_run(props, state, plan)) return { status: 'error', code: 'DELETE_PENDING' };
    const result = DeletionService_result(plan, state);
    props.deleteProperty(config.pendingKey);
    DeletionService_removeParts(props, props.getProperties());
    return result;
  } catch (error) {
    return { status: 'error', code: props.getProperty(config.pendingKey) ? 'DELETE_PENDING' :
      error.code === 'DELETE_SIZE' ? error.code : 'DELETE_ERROR' };
  } finally {
    lock.releaseLock();
  }
}
