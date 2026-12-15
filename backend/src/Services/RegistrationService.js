/** Нормализует форму пакета, сохраняя значения и типы всех ячеек без изменений. */
function RegistrationService_payload(payload) {
  if (!payload || !RegistrationDiagnostics_validRequestId(payload.registrationRequestId)) {
    throw RegistrationDiagnostics_error('REQUEST_ID', 'Не задан корректный registrationRequestId.');
  }
  const config = CONFIG.REGISTRATION.SERVER, editing = payload.mode === config.editMode;
  if (!editing && !config.primaryModes.includes(payload.mode)) throw RegistrationDiagnostics_error('MODE', 'Этот режим регистрации не поддерживается.');
  if (payload.version !== 1 || !payload.portals || typeof payload.portals !== 'object' || Array.isArray(payload.portals)) {
    throw RegistrationDiagnostics_error('PAYLOAD', 'Неверная версия или структура пакета.');
  }
  if (Object.keys(payload.portals).some(function(k) {
    return !Object.prototype.hasOwnProperty.call(config.registries, k) || editing && !config.registries[k].statusColumn;
  })) {
    throw RegistrationDiagnostics_error('PAYLOAD', 'Неизвестный портал.');
  }
  const portals = {};
  Object.keys(config.registries).forEach(function(key) {
    const rows = Object.prototype.hasOwnProperty.call(payload.portals, key) ? payload.portals[key] : [];
    const spec = config.registries[key];
    if (!Array.isArray(rows) || rows.length > config.maxRowsPerPortal) {
      throw RegistrationDiagnostics_error('PAYLOAD', 'Недопустимый размер портала: ' + key);
    }
    // Старые пакеты РДМ сохраняют исходную ширину и отпечаток при повторной отправке.
    let width = spec.width;
    if (editing) width++; // Последний столбец — Источник.
    else if (spec.legacyWidth && rows[0]?.length === spec.legacyWidth) width = spec.legacyWidth;
    rows.forEach(function(row) {
      if (!Array.isArray(row) || row.length !== width || RegistrationService_blank(row[0])) {
        throw RegistrationDiagnostics_error('PAYLOAD', 'Неверная структура строки портала: ' + key);
      }
      row.forEach(function(value) {
        if (!['string', 'number', 'boolean'].includes(typeof value) ||
            (typeof value === 'number' && !Number.isFinite(value))) {
          throw RegistrationDiagnostics_error('PAYLOAD', 'Недопустимый тип значения портала: ' + key);
        }
      });
    });
    if (rows.length) portals[key] = rows.map(function(row) { return row.slice(); });
  });
  if (!Object.keys(portals).length) throw RegistrationDiagnostics_error('EMPTY', editing ? 'Нет изменений для регистрации' : 'Нет строк для регистрации.');
  return { version: 1, registrationRequestId: payload.registrationRequestId, mode: payload.mode, portals: portals,
    monitorSpreadsheetId: payload.monitorSpreadsheetId, requestedAt: payload.requestedAt };
}

function RegistrationService_blank(value) { return value === '' || value === null || value === undefined; }
function RegistrationService_supplierName(value) { return String(value).trim().replace(/\s+/g, ' '); }
function RegistrationService_failure(id, code, message, state, terminal) {
  return { status: 'error', registrationRequestId: id, code: code, message: message,
    state: state || 'REJECTED', terminal: terminal === true };
}

/**
 * Координатор: общая блокировка, оперативный буфер, запись, компенсация.
 * @param {Object} input Зафиксированный клиентом пакет.
 * @return {Object} Результат текущего выполнения без сохранения состояния запроса.
 */
function RegistrationService_register(input, requestContext, diagnostic) {
  const trace = RegistrationDiagnostics_trace(input && input.registrationRequestId);
  trace.diagnostic = diagnostic;
  const lock = RegistrationDiagnostics_diagnosticCall(diagnostic, 'lock', 'REGISTRATION_LOCK_FAILED', function() {
    return LockService.getScriptLock();
  });
  let held = false, plan, result;
  try {
    held = RegistrationDiagnostics_stage(trace, 'lock', function() { return lock.tryLock(CONFIG.REGISTRATION.SERVER.lockTimeoutMs); });
    if (!held) {
      trace.stages[trace.stages.length - 1].status = 'ERROR';
      return result = RegistrationService_failure(trace.registrationRequestId, 'LOCK_BUSY', 'Регистратор занят. Повторите тот же запрос.', 'WAITING', false);
    }
    const payload = RegistrationService_payload(input);
    const editing = payload.mode === CONFIG.REGISTRATION.SERVER.editMode;
    const stockEnabled = editing || CONFIG.REGISTRATION.OPTIONS.stockEnabled;
    const ss = RegistrationDiagnostics_stage(trace, 'openCentral', DirectoryRepository_getSpreadsheet);
    try {
      const config = RegistrationDiagnostics_stage(trace, 'configuration', function() { return RegistrationService_config(payload); });
      // Один общий буфер подготовлен до первой записи и живёт только в этом вызове.
      plan = RegistrationDiagnostics_stage(trace, 'recoveryPlan', function() {
        return editing ? RegistrationService_buildEditPlan(payload, config, trace) : RegistrationService_buildPlan(payload, config, trace);
      });
      RegistrationDiagnostics_stage(trace, 'stockControl', function() {
        if (stockEnabled) StockService_control(plan);
      });
      if (!stockEnabled) trace.stages[trace.stages.length - 1].status = 'SKIPPED';
      // Проверяем принадлежность попытки после подготовки и до первой записи.
      RegistrationDiagnostics_stage(trace, 'beforeWrite', function() { RegistrationRequestService_beforeWrite(requestContext, diagnostic); });
    } catch (err) {
      // До окончания подготовки бизнес-данные не изменялись; откат не требуется.
      const code = RegistrationDiagnostics_expectedErrorCode(err);
      if (code === 'COMMIT_PENDING') {
        result = RegistrationService_failure(payload.registrationRequestId, 'LOCK_BUSY', err.message, 'WAITING', false);
        result.retryable = true;
        return result;
      }
      result = RegistrationService_failure(payload.registrationRequestId,
        code || 'PREPARE_ERROR', code ? err.message : 'Не удалось подготовить регистрационный пакет.', 'REJECTED', true);
      if (code && err.details) result.details = err.details;
      return result;
    }
    try {
      // RegistrationRepository_writeBook проверяет подтверждение каждого пакета. Общий этап включает
      // эти проверки; после его успеха публикация уже не попадает в компенсацию.
      RegistrationDiagnostics_stage(trace, 'writeControl', function() {
        const books = RegistrationRepository_groupEdits(plan.edits);
        Object.keys(books).forEach(function(id) {
          const edits = books[id], start = Date.now();
          const registries = Array.from(new Set(edits.map(function(e) { return e.registry; })));
          try {
            RegistrationRepository_writeBook(id, edits);
            registries.forEach(function(key) {
              trace.stages.push({ stage: 'register.' + key, status: 'OK', startedAt: start,
                endedAt: Date.now(), durationMs: Date.now() - start,
                rows: plan.counts[key], sharedBatch: registries.join('+') });
            });
          } catch (err) {
            RegistrationDiagnostics_noteException(diagnostic, 'register.' + registries[0], 'REGISTRY_WRITE_FAILED', err);
            const error = RegistrationDiagnostics_diagnosticError(RegistrationDiagnostics_expectedErrorCode(err) || 'WRITE_ERROR');
            registries.forEach(function(key) {
              trace.stages.push({ stage: 'register.' + key, status: 'ERROR', startedAt: start,
                endedAt: Date.now(), durationMs: Date.now() - start, rows: plan.counts[key],
                code: error.code, message: error.message });
            });
            throw err;
          }
        });
      });
      // Склад следует ПОСЛЕ всех реестров, даже когда находится в той же книге ЕР.
      if (stockEnabled) {
        RegistrationDiagnostics_stage(trace, 'stockUpdate', function() { StockService_update(plan); });
      }
    } catch (err) {
      const code = RegistrationDiagnostics_expectedErrorCode(err);
      const cause = code ? err.message : 'Не удалось выполнить запись регистрации.';
      if (code === 'WRITE_UNKNOWN') {
        return result = RecoveryService_fail(plan, trace, { stage: 'writeControl', cause: cause,
          compensation: 'NOT_ATTEMPTED_UNKNOWN_WRITE' });
      }
      return result = RegistrationService_compensate(plan, trace, cause);
    }
    return result = RegistrationService_publishAndFinish(ss, plan, lock, trace);
  } catch (err) {
    RegistrationDiagnostics_noteException(diagnostic, 'registration', 'REGISTRATION_STEP_FAILED', err);
    const code = RegistrationDiagnostics_expectedErrorCode(err);
    return result = RegistrationService_failure(trace.registrationRequestId, code || 'SERVER_ERROR',
      code ? err.message : 'Не удалось безопасно завершить регистрацию.', 'ERROR', false);
  } finally {
    if (held) RegistrationDiagnostics_diagnosticCall(diagnostic, 'lock.release', 'REGISTRATION_LOCK_RELEASE_FAILED', function() { lock.releaseLock(); });
    if (diagnostic && result && result.status === 'error') {
      const failed = trace.stages.find(function(item) { return item.status === 'ERROR'; });
      if (failed) diagnostic.stage = failed.stage;
    }
    RegistrationDiagnostics_emit(trace, result, diagnostic);
  }
}

/**
 * Адреса и начальные координаты — только актуальная АДМИНКА.
 * @param {Object} payload Нормализованный пакет с активными порталами.
 * @return {Object} Серверные назначения, без изменения формул следующих строк.
 * @throws {Error} Некорректный URL, лист или столбец назначения.
 */
function RegistrationService_config(payload) {
  const id = CONFIG.SPREADSHEET.ID;
  const rows = RegistrationRepository_values(id, [CONFIG.REGISTRATION.SERVER.adminRange])[0];
  const config = {}, keys = new Set(Object.keys(payload.portals));
  if (payload.mode === CONFIG.REGISTRATION.SERVER.editMode) {
    Object.keys(payload.portals).forEach(function(key) {
      const width = CONFIG.REGISTRATION.SERVER.registries[key].width;
      payload.portals[key].forEach(function(row) { keys.add(RegistrationService_editSource(key, row, width)); });
    });
  }
  keys.forEach(function(key) {
    const spec = CONFIG.REGISTRATION.SERVER.registries[key], row = rows[spec.index] || [];
    const match = String(row[2] || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!match) throw RegistrationDiagnostics_error('ADMIN_CONFIG', 'Не указан URL реестра: ' + key);
    const start = RegistrationRepository_parseStart(row[3]);
    if (start.sheet !== spec.sheet || start.col !== spec.col || start.row < 1) {
      throw RegistrationDiagnostics_error('ADMIN_CONFIG', 'Назначение не соответствует структуре реестра: ' + key);
    }
    if ((key === 'RP' || key === 'NM') && match[1] !== id) {
      throw RegistrationDiagnostics_error('ADMIN_CONFIG', 'РП и НМ должны находиться в УСТАНОВОЧНОЙ ТАБЛИЦЕ.');
    }
    config[key] = { spreadsheetId: match[1], sheet: start.sheet, baseRow: start.row,
      col: start.col, width: spec.width, nextRow: key === 'RP' || key === 'NM' ? row[4] : null };
  });
  return config;
}

/**
 * Готовит все прямоугольники до записи. operationId проверяется отдельно в каждом
 * реестре; одинаковый ID между ЕР и РДМ допустим. РП нормализует только пробелы,
 * сохраняет регистр и применяет последнее значение внутри пакета.
 * @param {Object} payload Нормализованные строки четырёх порталов.
 * @param {Object} config Назначения из АДМИНКИ.
 * @param {Object} trace Накопитель технических измерений.
 * @return {Object} Буфер записи: адреса, новые значения, количества и нужные снимки.
 * @throws {Error} Дубликат, занятый диапазон, неверная группа или ошибка чтения.
 */
function RegistrationService_buildPlan(payload, config, trace) {
  RegistrationDiagnostics_stage(trace, 'nextRows', function() {
    ['ER', 'RDM'].forEach(function(key) {
      const c = config[key];
      if (c) c.nextRow = ((RegistrationRepository_values(c.spreadsheetId, ["'" + c.sheet + "'!" + CONFIG.REGISTRATION.SERVER.nextRowCell])[0][0] || [])[0]);
    });
    Object.keys(config).forEach(function(key) {
      const c = config[key];
      if (!Number.isInteger(c.nextRow) || c.nextRow < c.baseRow) {
        throw RegistrationDiagnostics_error('NEXT_ROW', 'Некорректна следующая строка для записи: ' + key);
      }
    });
  });
  return RegistrationDiagnostics_stage(trace, 'validation', function() {
    const plan = { registrationRequestId: payload.registrationRequestId, payload: payload,
      edits: [], counts: {}, operationIds: {}, createdAt: new Date().toISOString() };
    function add(key, row, col, values, kind) {
      if (!values.length) return;
      const c = config[key];
      plan.edits.push({ registry: key, spreadsheetId: c.spreadsheetId, sheet: c.sheet,
        row: row, col: col, values: values, kind: kind || 'APPEND' });
    }
    ['ER', 'RDM'].forEach(function(key) {
      if (!config[key]) return;
      const c = config[key], incoming = payload.portals[key], seen = new Set();
      const registered = c.nextRow > c.baseRow ? RegistrationRepository_values(c.spreadsheetId,
        [RegistrationRepository_range(c.sheet, c.baseRow, 1, c.nextRow - c.baseRow, 1)])[0] : [];
      const existing = new Set(registered.filter(function(r) { return !RegistrationService_blank(r[0]); })
        .map(function(r) { return JSON.stringify(r[0]); }));
      incoming.forEach(function(row) {
        const id = JSON.stringify(row[0]);
        if (seen.has(id) || existing.has(id)) throw RegistrationDiagnostics_error('DUPLICATE_OPERATION_ID',
          'Повторный operationId в реестре ' + key + '.');
        seen.add(id);
      });
      plan.operationIds[key] = incoming.map(function(row) { return row[0]; });
      plan.counts[key] = incoming.length;
      add(key, c.nextRow, 1, incoming);
    });
    if (config.RP) {
      const c = config.RP, existing = c.nextRow > c.baseRow ? RegistrationRepository_values(c.spreadsheetId,
        [RegistrationRepository_range(c.sheet, c.baseRow, 2, c.nextRow - c.baseRow, 2)])[0] : [];
      const byName = new Map(), winners = new Map();
      existing.forEach(function(row, index) {
        if (RegistrationService_blank(row[0])) return;
        const key = RegistrationService_supplierName(row[0]);
        const positions = byName.get(key) || [];
        positions.push(c.baseRow + index);
        byName.set(key, positions);
      });
      payload.portals.RP.forEach(function(row) {
        const name = RegistrationService_supplierName(row[0]);
        if (!name) throw RegistrationDiagnostics_error('SUPPLIER_NAME', 'Пустое имя поставщика после нормализации.');
        winners.delete(name);
        winners.set(name, [name, row[1]]);
      });
      let next = c.nextRow;
      winners.forEach(function(row, name) {
        const positions = byName.get(name) || [];
        if (positions.length > 1) throw RegistrationDiagnostics_error('SUPPLIER_AMBIGUOUS', 'Имя поставщика соответствует нескольким строкам.');
        add('RP', positions.length ? positions[0] : next++, 2, [row], positions.length ? 'UPSERT' : 'APPEND');
      });
      plan.counts.RP = winners.size;
    }
    if (config.NM) {
      const c = config.NM, source = payload.portals.NM;
      const headerRange = CONFIG.REGISTRATION.MATERIALS_REFERENCE.SOURCE_GROUPS_RANGE;
      const header = (RegistrationRepository_values(c.spreadsheetId, ["'" + c.sheet + "'!" + headerRange])[0][0] || []);
      const groupStart = RegistrationRepository_parseStart("'" + c.sheet + "'!" + headerRange.split(':')[0]).col;
      const groups = new Map();
      header.forEach(function(name, index) {
        const key = String(name || '').trim(), positions = groups.get(key) || [];
        if (key) { positions.push(groupStart + index); groups.set(key, positions); }
      });
      add('NM', c.nextRow, 1, source.map(function(row) { return row.slice(0, 2); }));
      add('NM', c.nextRow, 4, source.map(function(row) { return row.slice(2, 4); }));
      source.forEach(function(row, index) {
        const columns = new Set();
        String(row[4]).split(',').map(function(name) { return name.trim(); }).filter(Boolean).forEach(function(name) {
          const positions = groups.get(name) || [];
          if (positions.length !== 1) throw RegistrationDiagnostics_error('MATERIAL_GROUP', 'Неизвестная или неоднозначная группа материала.');
          columns.add(positions[0]);
        });
        // Соседние TRUE объединяются; невыбранные ячейки матрицы не записываются.
        const sorted = Array.from(columns).sort(function(a, b) { return a - b; });
        for (let i = 0; i < sorted.length;) {
          let end = i + 1;
          while (end < sorted.length && sorted[end] === sorted[end - 1] + 1) end++;
          add('NM', c.nextRow + index, sorted[i], [Array(end - i).fill(true)], 'NM_GROUP');
          i = end;
        }
      });
      plan.counts.NM = source.length;
    }
    const books = RegistrationRepository_groupEdits(plan.edits);
    Object.keys(books).forEach(function(id) { RegistrationRepository_snapshot(id, books[id]); });
    // Снимки содержат только те ячейки, которые действительно будут изменены.
    // После проверки пустых APPEND сохраняем один признак вместо матрицы null.
    // UPSERT и выбранные группы НМ сохраняют точные прежние значения, включая FALSE.
    plan.edits.forEach(function(edit) {
      if (edit.kind === 'UPSERT') return;
      edit.before.forEach(function(row) {
        row.forEach(function(value) {
          if (RegistrationRepository_enteredKey(value) === 'empty') return;
          if (edit.kind === 'NM_GROUP' && value && typeof value.boolValue === 'boolean') return;
          throw RegistrationDiagnostics_error('TARGET_OCCUPIED', 'Область следующей строки для записи уже занята.');
        });
      });
      if (edit.kind === 'APPEND') {
        edit.beforeEmpty = true;
        delete edit.before;
      }
    });
    return plan;
  });
}

/** Безопасный для журнала и окна отказа номер операции с обозначением реестра. */
function RegistrationService_editOperationLabel(key, id) {
  const registry = key === 'ER' ? 'ЕР' : 'РДМ';
  return registry + ', ID ' + String(id).replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 120);
}

/** Ошибка проверки пакета изменений с адресом операции и контролируемой причиной. */
function RegistrationService_editError(code, key, id, reason) {
  const error = RegistrationDiagnostics_error(code, RegistrationService_editOperationLabel(key, id) + '. ' + reason);
  error.registrationEditIssue = true;
  return error;
}

function RegistrationService_editSource(key, row, width) {
  const sources = CONFIG.REGISTRATION.SERVER.editSources, value = row[width];
  if (!Object.prototype.hasOwnProperty.call(sources, value)) {
    throw RegistrationService_editError('EDIT_SOURCE', key, row[0], 'Укажите источник ЕР или РДМ.');
  }
  return sources[value];
}

/**
 * Готовит перезапись и переносы для ТЗ №54 под общей блокировкой регистратора.
 * @param {Object} payload Порталы с последним служебным столбцом «Источник».
 * @param {Object} config Назначения и начальные строки из АДМИНКИ.
 * @param {Object} trace Этапы существующего технического журнала.
 * @return {Object} План с адресами записи, снимками для отката и прежними движениями склада.
 */
function RegistrationService_buildEditPlan(payload, config, trace) {
  const server = CONFIG.REGISTRATION.SERVER;
  const plan = { registrationRequestId: payload.registrationRequestId, payload: payload,
    edits: [], counts: {}, operationIds: {}, createdAt: new Date().toISOString(), previousPortals: {} };
  const requests = [], ids = new Set(), snapshots = [];
  for (const [target, rows] of Object.entries(payload.portals)) {
    plan.counts[target] = rows.length;
    plan.operationIds[target] = rows.map(row => row[0]);
    for (const row of rows) {
      const width = config[target].width;
      const origin = RegistrationService_editSource(target, row, width), id = DeletionService_id(row[0]);
      if (id === null) throw RegistrationService_editError('EDIT_SOURCE', origin, row[0], 'Не задан корректный ID операции.');
      if (ids.has(id)) throw RegistrationService_editError('EDIT_DUPLICATE', target, id, 'ID повторяется в пакете изменений.');
      ids.add(id);
      requests.push({ target, origin, id, values: row.slice(0, width) });
    }
  }

  const indexes = RegistrationDiagnostics_stage(trace, 'nextRows', function() {
    const result = {};
    for (const [key, layout] of Object.entries(config)) {
      const prefix = "'" + layout.sheet.replace(/'/g, "''") + "'!";
      const column = RegistrationRepository_column(server.registries[key].idColumn);
      const [values, next] = RegistrationRepository_values(layout.spreadsheetId, [
        prefix + column + layout.baseRow + ':' + column, prefix + server.nextRowCell
      ]);
      const rows = new Map();
      values.forEach(function(row, index) {
        const id = DeletionService_id(row[0]);
        if (ids.has(id)) rows.set(id, rows.has(id) ? null : layout.baseRow + index); // null — несколько физических строк ID.
      });
      result[key] = rows;
      layout.nextRow = next[0]?.[0];
    }
    return result;
  });

  function collect(key, row, values) {
    const layout = config[key];
    const edit = { registry: key, spreadsheetId: layout.spreadsheetId, sheet: layout.sheet,
      row, col: layout.col, values: [values] };
    snapshots.push(edit);
    return edit;
  }

  return RegistrationDiagnostics_stage(trace, 'validation', function() {
    for (const item of requests) {
      const { target, origin, id, values } = item;
      const originRow = indexes[origin].get(id);
      if (!originRow) throw RegistrationService_editError('EDIT_SOURCE', origin, id,
        originRow === null ? 'Найдено несколько исходных записей.' : 'Исходная запись не найдена.');
      item.old = collect(origin, originRow, Array(config[origin].width).fill(''));
      if (origin === target) continue;
      const targetRow = indexes[target].get(id);
      if (targetRow === null) throw RegistrationService_editError('EDIT_CONFLICT', target, id, 'Найдено несколько записей назначения.');
      if (targetRow === undefined) {
        const layout = config[target];
        if (!Number.isSafeInteger(layout.nextRow) || layout.nextRow < layout.baseRow) {
          throw RegistrationService_editError('EDIT_TARGET', target, id, 'Некорректна следующая строка для записи.');
        }
        item.append = true;
        item.destination = collect(target, layout.nextRow++, values);
      } else {
        item.destination = collect(target, targetRow, values);
      }
    }
    const books = RegistrationRepository_groupEdits(snapshots);
    Object.keys(books).forEach(book => RegistrationRepository_snapshot(book, books[book], true));
    for (const item of requests) {
      const { target, origin, id, values, old, destination } = item;
      const statusColumn = server.registries[origin].statusColumn;
      const oldRow = old.effective[0], status = oldRow[statusColumn - 1];
      if (DeletionService_id(oldRow[0]) !== id) throw RegistrationService_editError('EDIT_SOURCE', origin, id, 'Исходная запись не найдена.');
      if (status === CONFIG.REGISTRATION.DELETE.protectedStatus || DeletionService_inactiveStatus(status)) {
        throw RegistrationService_editError('EDIT_STATUS', origin, id, 'Исходная операция имеет статус «' + status + '».');
      }
      (plan.previousPortals[origin] || (plan.previousPortals[origin] = [])).push(oldRow);
      delete old.effective;
      if (origin === target) {
        old.kind = 'UPDATE';
        old.values = [values];
      } else {
        if (item.append) {
          if (destination.before[0].some(value => RegistrationRepository_enteredKey(value) !== 'empty')) {
            throw RegistrationService_editError('EDIT_TARGET', target, id, 'Область следующей строки для записи занята.');
          }
          destination.kind = 'APPEND';
          destination.beforeEmpty = true;
          delete destination.before;
        } else {
          const targetRow = destination.effective[0], targetStatus = server.registries[target].statusColumn;
          if (DeletionService_id(targetRow[0]) !== id || targetRow[targetStatus - 1] !== server.movedStatus) {
            throw RegistrationService_editError('EDIT_CONFLICT', target, id, 'В реестре назначения уже есть действующая запись с этим ID.');
          }
          destination.kind = 'UPDATE';
        }
        delete destination.effective;
        old.kind = 'UPDATE';
        old.col = statusColumn;
        old.values = [[server.movedStatus]];
        old.before = [[old.before[0][statusColumn - 1]]];
        plan.edits.push(destination);
      }
      plan.edits.push(old);
    }
    return plan;
  });
}

/**
 * Компенсация не запускает новую регистрацию и не удаляет физические строки.
 * @param {Object} plan Оперативный буфер текущего выполнения.
 * @param {Object} trace Технические измерения текущего выполнения.
 * @param {string} cause Причина восстановления, без исходных данных.
 * @return {Object} ROLLED_BACK либо ERROR с необходимостью ручной диагностики.
 * При ошибке адреса диапазонов попадают в технический лог без исходных значений.
 */
function RegistrationService_compensate(plan, trace, cause) {
  try {
    RegistrationDiagnostics_stage(trace, 'compensation', function() {
      RegistrationRepository_restore(plan);
    });
    const result = RegistrationService_failure(plan.registrationRequestId, 'REGISTRATION_ROLLED_BACK',
      'Регистрация не завершена; изменения восстановлены. ' + cause, 'ROLLED_BACK', true);
    return result;
  } catch (err) {
    trace.recoveryRanges = plan.edits.map(function(edit) {
      return { registry: edit.registry, spreadsheetId: edit.spreadsheetId,
        range: RegistrationRepository_range(edit.sheet, edit.row, edit.col, edit.values.length, edit.values[0].length) };
    });
    const result = RecoveryService_fail(plan, trace, { stage: 'compensation', cause: cause,
      compensation: RegistrationDiagnostics_expectedErrorCode(err) || 'RECOVERY_FAILED' });
    return result;
  }
}

/**
 * Публикация после подтверждения обязательной записи. Ошибки — предупреждения.
 * Публикация не попадает в ветку компенсации регистрационных данных.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss Открытая центральная таблица.
 * @param {Object} plan Оперативный буфер подтверждённой регистрации.
 * @param {GoogleAppsScript.Lock.Lock} lock Уже удерживаемая центральная ScriptLock.
 * @param {Object} trace Технические измерения.
 * @return {Object} Успех основной регистрации и отдельные warnings.
 */
function RegistrationService_publishAndFinish(ss, plan, lock, trace) {
  const warnings = [], counts = plan.counts;
  function service(name, enabled, fn) {
    if (!enabled) { RegistrationDiagnostics_skip(trace, name); return; }
    try { RegistrationDiagnostics_stage(trace, name, fn); }
    catch (err) {
      const code = RegistrationDiagnostics_expectedErrorCode(err);
      warnings.push({ stage: name, code: code || 'SERVICE_ERROR',
        message: code ? err.message : 'Не удалось выполнить служебный этап.' });
    }
  }
  service('materialsReference', !!counts.NM && CONFIG.REGISTRATION.OPTIONS.generateMaterialsReferenceEnabled, function() {
    MaterialsService_publish(ss, lock);
  });
  service('supplierTimestamp', !!counts.RP && CONFIG.REGISTRATION.OPTIONS.updateDirectoryTimestampsEnabled, function() {
    DirectoryRepository_touchSuppliers(ss);
  });
  // Даже при ошибке генератора его A1 могла успеть обновиться: инвалидируем
  // релевантные реестры и в этом случае. Чужие ключи данных не очищаем.
  service('webCache', !!(counts.NM || counts.RP), function() {
    SpreadsheetApp.flush();
    DirectoryService_invalidateRegistry(ss, counts);
  });
  return RegistrationDiagnostics_stage(trace, 'finish', function() {
    return { status: 'success', registrationRequestId: plan.registrationRequestId,
      state: 'COMPLETED', terminal: true, counts: counts, warnings: warnings };
  });
}
