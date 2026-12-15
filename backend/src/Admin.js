/**
 * Utilities for manual runs from the Apps Script editor (select the function and press Run).
 * These functions are NOT registered in the Router and are not reachable through the Web App.
 * Put new manual/maintenance functions here as Admin_*.
 */

/**
 * Creates a repeating trigger that refreshes the directory cache in CacheService
 * (entries live at most 6 hours). Replaces an existing trigger for the same handler.
 */
function Admin_createPreloadCacheTrigger() {
  const triggerConfig = CONFIG.TRIGGERS.PRELOAD_CACHE;
  Admin_deleteTriggersByHandler_(triggerConfig.HANDLER);
  ScriptApp.newTrigger(triggerConfig.HANDLER)
    .timeBased()
    .everyHours(triggerConfig.EVERY_HOURS)
    .create();
  Logger.log('Trigger created: ' + triggerConfig.HANDLER + ', every ' + triggerConfig.EVERY_HOURS + ' h.');
}

/** Deletes the cache refresh trigger. */
function Admin_deletePreloadCacheTrigger() {
  const deleted = Admin_deleteTriggersByHandler_(CONFIG.TRIGGERS.PRELOAD_CACHE.HANDLER);
  Logger.log('Triggers deleted: ' + deleted);
}

/**
 * Checks every directory of the registry without touching the cache: logs its table ID, range,
 * whether the source table can be opened and whether the range can be read. Use it to find the
 * registry row behind errors such as "Range not found".
 */
function Admin_diagnoseDirectories() {
  const centralId = CONFIG.SPREADSHEET.ID;
  const registry = DirectoryService_getTimestamps(null);
  Logger.log('Central spreadsheet: ' + centralId + ' | directories: ' + registry.timestamps.length);

  registry.timestamps.forEach(function (item) {
    const problems = [];
    let tableName = 'central';
    let spreadsheet = null;

    if (item.directory.toLowerCase().trim() === CONFIG.SHEETS.EMPLOYEES.NAME.toLowerCase()) {
      // The employee directory is built from the coordinate arrays sheet, not from the registry range.
      const central = SpreadsheetApp.openById(centralId);
      [CONFIG.SHEETS.EMPLOYEES.NAME, CONFIG.SHEETS.EMPLOYEE_MONITOR_ARRAYS.NAME].forEach(function (name) {
        if (!central.getSheetByName(name)) problems.push('sheet "' + name + '" not found');
      });
      Logger.log((problems.length ? '[PROBLEM] ' : '[OK] ') + item.directory +
        ' | employee directory (range from the arrays sheet)' +
        (problems.length ? ' | ' + problems.join('; ') : ''));
      return;
    }

    if (!item.range) {
      problems.push('range is empty');
    } else {
      const sourceId = item.tableId || centralId;
      try {
        spreadsheet = SpreadsheetApp.openById(sourceId);
        tableName = spreadsheet.getName();
      } catch (error) {
        problems.push('cannot open table ' + sourceId + ': ' + error.message);
      }

      if (spreadsheet) {
        try {
          spreadsheet.getRange(item.range).getDisplayValues();
        } catch (error) {
          problems.push('cannot read range in "' + tableName + '": ' + error.message);
        }
      }
    }

    Logger.log((problems.length ? '[PROBLEM] ' : '[OK] ') + item.directory +
      ' | table: ' + (item.tableId || '(central)') + ' | range: ' + item.range +
      (problems.length ? ' | ' + problems.join('; ') : ''));
  });
}

function Admin_deleteTriggersByHandler_(handlerName) {
  const triggers = ScriptApp.getProjectTriggers().filter(function (trigger) {
    return trigger.getHandlerFunction() === handlerName;
  });
  triggers.forEach(function (trigger) {
    ScriptApp.deleteTrigger(trigger);
  });
  return triggers.length;
}

/**
 * Logs what is currently stored in CacheService for the directories: registry, directory data
 * and employee directories. CacheService cannot list keys, so they are rebuilt from the registry.
 * Read-only: does not write or clear the cache.
 */
function Admin_inspectDirectoryCache() {
  const cacheConfig = CONFIG.DIRECTORIES.CACHE;
  const employeesName = CONFIG.SHEETS.EMPLOYEES.NAME.toLowerCase();
  const registry = DirectoryService_getTimestamps(null);
  const cache = CacheService.getScriptCache();

  // key -> { label, expectedTimestamp }
  const entries = {};
  const addEntry = function (key, label, expectedTimestamp) {
    entries[key] = { label: label, expectedTimestamp: expectedTimestamp };
  };
  const encode = function (value) {
    return encodeURIComponent(value.toLowerCase().trim());
  };

  addEntry(cacheConfig.REGISTRY_KEY_PREFIX + 'ALL', 'registry (all types)');
  registry.timestamps.forEach(function (item) {
    const dirKey = item.directory.toLowerCase().trim();
    const monitorTypes = item.monitorType
      ? item.monitorType.split(/,|\n|;/).map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean)
      : [];

    monitorTypes.forEach(function (type) {
      addEntry(cacheConfig.REGISTRY_KEY_PREFIX + encodeURIComponent(type), 'registry (type: ' + type + ')');
    });

    if (dirKey === employeesName) {
      monitorTypes.forEach(function (type) {
        addEntry(
          cacheConfig.EMPLOYEE_KEY_PREFIX + encodeURIComponent(type),
          'employees "' + item.directory + '" (type: ' + type + ')',
          item.timestamp
        );
      });
    } else {
      addEntry(cacheConfig.TIMESTAMP_KEY_PREFIX + encode(item.directory), 'timestamp of "' + item.directory + '"');
      addEntry(cacheConfig.DATA_KEY_PREFIX + encode(item.directory), 'directory "' + item.directory + '"', item.timestamp);
    }
  });

  const keys = Object.keys(entries);
  const cached = cache.getAll(keys);
  let found = 0;
  let stale = 0;

  Logger.log('Directory cache: ' + keys.length + ' keys checked, ' + registry.timestamps.length + ' directories in registry.');
  keys.forEach(function (key) {
    const entry = entries[key];
    const value = cached[key];
    if (value === undefined || value === null) {
      Logger.log('[NOT CACHED] ' + entry.label + ' | ' + key);
      return;
    }
    found++;
    const description = Admin_describeCacheEntry_(value, entry.expectedTimestamp);
    if (description.stale) stale++;
    Logger.log('[CACHED] ' + entry.label + ' | ' + key + ' | ' + description.text);
  });
  Logger.log('Summary: cached ' + found + ', not cached ' + (keys.length - found) + ', stale ' + stale + '.');
}

/** Describes one cached value: size, freshness against the registry timestamp and a short preview. */
function Admin_describeCacheEntry_(value, expectedTimestamp) {
  const size = value.length + ' chars';
  let parsed = null;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    // Plain strings (timestamp keys) are not JSON.
  }

  if (parsed === null || typeof parsed !== 'object') {
    return { stale: false, text: size + ' | value: ' + value };
  }

  let freshness = '';
  let stale = false;
  if (expectedTimestamp !== undefined) {
    stale = parsed.timestamp !== expectedTimestamp;
    freshness = ' | ' + (stale ? 'STALE (cache: ' + parsed.timestamp + ', registry: ' + expectedTimestamp + ')'
      : 'actual (timestamp: ' + parsed.timestamp + ')');
  }

  let details = '';
  if (Array.isArray(parsed.timestamps)) {
    details = ' | directories: ' + parsed.timestamps.length;
  } else if (Array.isArray(parsed.data)) {
    const cols = parsed.data.length && parsed.data[0] ? parsed.data[0].length : 0;
    details = ' | rows x cols: ' + parsed.data.length + ' x ' + cols +
      ' | preview: ' + JSON.stringify(parsed.data.slice(0, 3));
  }

  return { stale: stale, text: size + freshness + details };
}

/** Чтение диагностики для ручной проверки владельцем; записи реестров не меняет. */
function Admin_readRegistrationRecoveryDiagnostic(requestId) {
  RecoveryService_owner();
  const config = CONFIG.REGISTRATION.RECOVERY, props = PropertiesService.getScriptProperties();
  const marker = JSON.parse(props.getProperty(config.prefix + requestId) || 'null');
  if (!marker || !marker.dataSaved) throw RegistrationDiagnostics_error('RECOVERY_DATA', config.messages.dataMissing);
  let text = '';
  for (let index = 0; index < marker.parts; index++) {
    const part = props.getProperty(config.dataPrefix + requestId + '_' + index);
    if (part === null) throw RegistrationDiagnostics_error('RECOVERY_DATA', config.messages.dataMissing);
    text += part;
  }
  const diagnostic = JSON.parse(text);
  if (RegistrationRequestService_hash(diagnostic) !== marker.hash) throw RegistrationDiagnostics_error('RECOVERY_DATA', config.messages.dataMissing);
  return diagnostic;
}

/**
 * Только подтверждение уже выполненной ручной проверки. Никаких операций восстановления.
 * Выполнять вручную в центральном проекте; HTTP-действие для этой функции не публикуется.
 */
function Admin_confirmRegistrationRecovery(requestId, confirmation) {
  RecoveryService_owner();
  const config = CONFIG.REGISTRATION.RECOVERY;
  if (confirmation !== config.confirmation) throw RegistrationDiagnostics_error('RECOVERY_CONFIRMATION', config.messages.confirmation);
  // ScriptLock с нулевым ожиданием не допускает снятия защиты во время бизнес-записи.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) throw RegistrationDiagnostics_error('RECOVERY_BUSY', config.messages.pending);
  try {
    return RegistrationRequestService_guard(function(props, all) {
      const requestKey = CONFIG.REGISTRATION.REQUEST.prefix + requestId;
      const record = JSON.parse(all[requestKey] || 'null'), markerKey = config.prefix + requestId;
      if (!record || record.id !== requestId ||
          !['RECOVERY_REQUIRED', 'UNKNOWN', 'WRITING', 'RECOVERY_CONFIRMED'].includes(record.state)) {
        throw RegistrationDiagnostics_error('RECOVERY_MISSING', config.messages.missing);
      }
      // Исходный запрос после ручного восстановления никогда не исполняется повторно.
      if (record.state !== 'RECOVERY_CONFIRMED') {
        record.state = 'RECOVERY_CONFIRMED'; record.nonce = null; record.writeStarted = false;
        record.result = RegistrationService_failure(requestId, 'RECOVERY_CONFIRMED', config.messages.resolved, 'RECOVERY_CONFIRMED', true);
        record.expiresAt = Date.now() + CONFIG.REGISTRATION.REQUEST.resultRetentionMs;
        RegistrationRequestService_store(props, all, record);
      } else if (!record.result || record.result.registrationRequestId !== requestId ||
          record.result.state !== 'RECOVERY_CONFIRMED' || record.result.terminal !== true) {
        throw RegistrationDiagnostics_error('RECOVERY_MISSING', config.messages.missing);
      }
      // Маркер удаляется последним. Повтор завершает только очистку этого инцидента.
      Object.keys(all).filter(function(key) { return key.indexOf(config.dataPrefix + requestId + '_') === 0; })
        .forEach(function(key) { props.deleteProperty(key); });
      if (all[markerKey]) props.deleteProperty(markerKey);
      return record.result;
    });
  } finally { lock.releaseLock(); }
}

/**
 * Продолжает уже сохранённый пакет в ручном контексте владельца.
 * Используется и при пустом отчёте Монитора. Новые операции не принимает.
 * @returns {string} Результат сверки без ID, значений и секретов.
 */
function Admin_resumeMaterialDeletionRecovery() {
  RecoveryService_owner();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.REGISTRATION.SERVER.lockTimeoutMs)) return 'DELETE_BUSY';
  try {
    const props = PropertiesService.getScriptProperties(), all = props.getProperties();
    const marker = all[CONFIG.REGISTRATION.DELETE.pendingKey];
    if (!marker) return 'NO_PENDING';
    const result = DeletionService_resume(props, all, JSON.parse(marker));
    return result ? 'RECOVERED' : 'DELETE_PENDING';
  } catch (error) {
    return 'DELETE_PENDING';
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ручная проверка из редактора Apps Script, открытого в проекте backend.
 * Проверяет объявленные OAuth-полномочия, текущего исполнителя, обязательную конфигурацию
 * и чтение маршрутов АДМИНКИ. Результат относится к аккаунту ручного запуска.
 * @return {{status: string, checks: Object[], scope: string}} Отчёт без секретных значений.
 */
function Admin_checkRegistrationReadiness() {
  const checks = [];
  function add(code, status, message) { checks.push({ code: code, status: status, message: message }); }
  function check(code, passed, ok, failed) { add(code, passed ? 'OK' : 'FAILED', passed ? ok : failed); }
  // При нехватке разрешений Apps Script останавливает запуск и открывает диалог согласия.
  // Не перехватываем остановку: продолжать проверку можно только после выдачи прав.
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, CONFIG.REGISTRATION.OAUTH_SCOPES.slice());
  add('OAUTH_STATUS', 'OK', 'Apps Script подтвердил разрешения регистратора.');

  const missing = Admin_readinessConfigIssues();
  check('REGISTRATION_CONFIG', missing.length === 0, 'Обязательные локальные параметры регистратора заполнены.',
    'Не заданы или некорректны настройки: ' + missing.join(', ') + '.');

  const owner = !CONFIG.REGISTRATION.REQUEST ?
    '' : CONFIG.REGISTRATION.REQUEST.executionOwnerEmail;
  const ownerConfigured = Admin_readinessEmail(owner);
  check('OWNER_CONFIG', ownerConfigured, 'Настройка исполнителя заполнена.',
    'Укажите в executionOwnerEmail согласованный адрес исполнителя при подготовке развёртывания.');

  let ownerMatches = false, inCentral = false;
  try {
    const email = Session.getEffectiveUser().getEmail();
    const available = Admin_readinessEmail(email);
    check('EFFECTIVE_USER_EMAIL', available, 'Email эффективного исполнителя доступен.',
      'Apps Script вернул пустой или некорректный email эффективного исполнителя.');
    if (available && ownerConfigured) {
      ownerMatches = email.toLowerCase() === owner.toLowerCase();
      check('OWNER_MATCH', ownerMatches, 'Эффективный исполнитель совпадает с executionOwnerEmail.',
        'Аккаунт ручного запуска отличается от executionOwnerEmail. Запустите проверку под настроенным исполнителем.');
    } else {
      add('OWNER_MATCH', 'SKIPPED', 'Для сравнения нужен доступный email и заполненная настройка исполнителя.');
    }
  } catch (error) {
    add('EFFECTIVE_USER_READ_FAILED', 'FAILED', 'Не удалось получить email эффективного исполнителя. Проверьте доступ userinfo.email.');
  }
  try {
    inCentral = DirectoryRepository_getSpreadsheet().getId() === CONFIG.SPREADSHEET.ID;
    check('CENTRAL_CONTEXT', inCentral, 'Установочная таблица доступна.', 'Проверьте доступ к Установочной таблице.');
  } catch (error) {
    add('CENTRAL_CONTEXT', 'FAILED', 'Не удалось открыть Установочную таблицу по ID.');
  }

  if (inCentral && ownerMatches && missing.length === 0) {
    try {
      const properties = PropertiesService.getScriptProperties();
      const token = properties.getProperty(CONFIG.REGISTRATION.SERVER.tokenProperty);
      for (const monitor of Object.values(CONFIG.REGISTRATION.DELETE.monitors)) {
        check('DELETE_TOKEN_PROPERTY', !!properties.getProperty(monitor.tokenProperty)?.trim(),
          'Ключ удаления настроен.', 'Не заполнено свойство ' + monitor.tokenProperty);
      }
      check('TOKEN_PROPERTY', typeof token === 'string' && token.trim() !== '',
        'Свойство общего ключа УТ заполнено.', 'В свойствах проекта УТ отсутствует непустой общий ключ регистрации.');
    } catch (error) {
      add('TOKEN_PROPERTY', 'FAILED', 'Не удалось прочитать свойство общего ключа УТ.');
    }
    try {
      const routes = RegistrationService_config({ portals: { ER: [], RDM: [], RP: [], NM: [] } });
      const invalid = ['RP', 'NM'].filter(function(key) {
        const route = routes[key];
        return !Number.isInteger(route.nextRow) || route.nextRow < route.baseRow;
      });
      check('ADMIN_ROUTES', invalid.length === 0, 'Маршруты ЕР, РДМ, РП и НМ читаются и проходят проверку структуры.',
        'На АДМИНКЕ некорректна следующая строка для: ' + invalid.join(', ') + '.');
    } catch (error) {
      const badRoute = error && error.code === 'ADMIN_CONFIG';
      add('ADMIN_ROUTES', 'FAILED', badRoute ?
        'Проверьте URL книг и начальные адреса ЕР, РДМ, РП и НМ на АДМИНКЕ.' :
        'Не удалось прочитать или разобрать маршруты АДМИНКИ. Проверьте разрешения и доступ к Sheets API.');
    }
    try {
      const { urls, manifest } = DeletionService_routes();
      const er = DeletionService_spreadsheetId(urls[0]?.[0]);
      const rdm = DeletionService_spreadsheetId(urls[1]?.[0]);
      DeletionRepository_layout('ЕР', er, manifest?.registries?.ЕР);
      DeletionRepository_layout('РДМ', rdm, manifest?.registries?.РДМ);
      check('DELETE_ROUTES', er !== rdm && er === CONFIG.REGISTRATION.STOCK.spreadsheetId,
        'Структура ЕР и РДМ доступна для удаления.', 'Проверьте соответствие книг ЕР, РДМ и склада.');
    } catch (error) {
      add('DELETE_ROUTES', 'FAILED', 'Проверьте URL, опубликованную структуру, заголовки и доступ к ЕР/РДМ.');
    }
  } else {
    add('DELETE_ROUTES', 'SKIPPED', 'Проверка структуры ЕР и РДМ пропущена.');
    add('DELETE_TOKEN_PROPERTY', 'SKIPPED', 'Проверка ключа удаления пропущена.');
    add('TOKEN_PROPERTY', 'SKIPPED', 'Чтение свойства доступно на этом шаге после проверок OAuth, УТ, исполнителя и конфигурации.');
    add('ADMIN_ROUTES', 'SKIPPED', 'Чтение маршрутов пропущено до прохождения предварительных проверок.');
  }
  const result = {
    status: checks.some(function(item) { return item.status === 'FAILED'; }) ? 'NOT_READY' : 'READY',
    checks: checks,
    scope: 'Ручной контекст. Работа опубликованного /exec, доступ к целевым книгам на запись и совпадение ключа Монитора не проверяются.'
  };
  console.log(JSON.stringify(result));
  return result;
}

function Admin_readinessEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Проверяет только наличие и совместимость обязательных параметров, возвращает имена полей. */
function Admin_readinessConfigIssues() {
  const issues = [];
  function text(value) { return typeof value === 'string' && value.trim() !== ''; }
  function fields(config, name, keys, acceptable) {
    keys.forEach(function(key) { if (!config || !acceptable(config[key])) issues.push(name + '.' + key); });
  }
  function whole(value) { return Number.isSafeInteger(value) && value >= 0; }
  function positive(value) { return whole(value) && value > 0; }
  function flag(value) { return typeof value === 'boolean'; }
  function map(value) { return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0; }
  function id(value) { return typeof value === 'string' && /^[a-zA-Z0-9_-]+$/.test(value); }

  const options = CONFIG.REGISTRATION.OPTIONS;
  fields(options, 'CONFIG.REGISTRATION.OPTIONS', ['stockEnabled', 'generateMaterialsReferenceEnabled',
    'updateDirectoryTimestampsEnabled', 'loggingEnabled'], flag);

  const server = CONFIG.REGISTRATION.SERVER;
  fields(server, 'CONFIG.REGISTRATION.SERVER', ['action', 'tokenProperty', 'adminRange', 'nextRowCell'], text);
  fields(server, 'CONFIG.REGISTRATION.SERVER', ['lockTimeoutMs'], whole);
  fields(server, 'CONFIG.REGISTRATION.SERVER', ['maxRowsPerPortal'], positive);
  ['ER', 'RDM', 'RP', 'NM'].forEach(function(key) {
    const route = server && server.registries && server.registries[key];
    const name = 'CONFIG.REGISTRATION.SERVER.registries.' + key;
    fields(route, name, ['sheet'], text);
    fields(route, name, ['index', 'width', 'col'], positive);
  });

  const materials = CONFIG.REGISTRATION.MATERIALS_REFERENCE;
  fields(CONFIG.SPREADSHEET, 'CONFIG.SPREADSHEET', ['ID'], id);
  fields(materials, 'CONFIG.REGISTRATION.MATERIALS_REFERENCE', ['SOURCE_GROUPS_RANGE'], text);
  if (options && options.generateMaterialsReferenceEnabled) {
    fields(materials, 'CONFIG.REGISTRATION.MATERIALS_REFERENCE', ['SOURCE_SHEET', 'SOURCE_DATA_RANGE',
      'TARGET_SHEET', 'TARGET_START_CELL', 'CLEAR_CELL', 'TIMESTAMP_CELL'], text);
    fields(materials, 'CONFIG.REGISTRATION.MATERIALS_REFERENCE', ['CLEAR_OLD_REFERENCE'], flag);
  }
  if (options && options.updateDirectoryTimestampsEnabled) {
    fields(server, 'CONFIG.REGISTRATION.SERVER', ['supplierTimestampCell'], text);
  }

  const request = CONFIG.REGISTRATION.REQUEST;
  fields(request, 'CONFIG.REGISTRATION.REQUEST', ['prefix', 'resultPrefix'], text);
  fields(request, 'CONFIG.REGISTRATION.REQUEST', ['admissionTimeoutMs', 'clockToleranceMs'], whole);
  fields(request, 'CONFIG.REGISTRATION.REQUEST', ['activityMs', 'resultRetentionMs', 'maxInitialAgeMs',
    'maxRecordBytes', 'maxStoreBytes', 'maxPacketBytes'], positive);
  fields(request, 'CONFIG.REGISTRATION.REQUEST', ['messages'], map);
  if (request && request.maxRecordBytes > request.maxStoreBytes) issues.push('CONFIG.REGISTRATION.REQUEST.maxRecordBytes');

  const recovery = CONFIG.REGISTRATION.RECOVERY;
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['prefix', 'dataPrefix', 'confirmation'], text);
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['recoveryGlobalBlockEnabled'], flag);
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['maxDiagnosticBytes'], positive);
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['chunkChars'], function(value) { return whole(value) && value >= 2; });
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['recoveryNotificationEmails'], function(value) {
    return Array.isArray(value) &&
           value.length > 0 &&
           value.every(Admin_readinessEmail);
  });
  if (recovery && Array.isArray(recovery.recoveryNotificationEmails) && recovery.recoveryNotificationEmails.length) {
    fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['subject', 'body'], text);
  }
  fields(recovery, 'CONFIG.REGISTRATION.RECOVERY', ['messages'], map);
  if (request && recovery) {
    const prefixes = [request.prefix, request.resultPrefix, recovery.prefix, recovery.dataPrefix];
    if (prefixes.every(text) && prefixes.some(function(prefix, i) {
      return prefixes.some(function(other, j) { return i !== j && prefix.indexOf(other) === 0; });
    })) issues.push('префиксы свойств CONFIG.REGISTRATION.REQUEST и CONFIG.REGISTRATION.RECOVERY');
  }

  const stock = CONFIG.REGISTRATION.STOCK;
  fields(stock, 'CONFIG.REGISTRATION.STOCK', ['timeZone'], text);
  if (options && options.stockEnabled) {
    fields(stock, 'CONFIG.REGISTRATION.STOCK', ['spreadsheetId'], id);
    fields(stock, 'CONFIG.REGISTRATION.STOCK', ['dataRange', 'readRange', 'timestampRange', 'dateFormatRange'], text);
    fields(stock, 'CONFIG.REGISTRATION.STOCK', ['reserveRows'], positive);
    fields(stock, 'CONFIG.REGISTRATION.STOCK', ['sources', 'fields', 'effects', 'messages'], map);
    fields(stock, 'CONFIG.REGISTRATION.STOCK', ['commentSeparator'], function(value) { return typeof value === 'string'; });
  }
  return issues;
}
