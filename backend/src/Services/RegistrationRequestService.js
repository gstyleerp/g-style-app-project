/**
 * Кратковременный допуск и результат запросов: текущее поручение §§6–7.
 * Метаданные защищает отдельная UserLock владельца; бизнес-запись — прежняя ScriptLock.
 * Обязательная предпосылка: Web App USER_DEPLOYING, executionOwnerEmail задан владельцем.
 * Проверка effective user запрещает использовать раздельные UserLock разных исполнителей.
 * RAM-снимки здесь не сохраняются; неизвестный исход никогда не переисполняется.
 */

function RegistrationRequestService_failure(payload, code, state, terminal) {
  return RegistrationService_failure(payload && payload.registrationRequestId, code,
    CONFIG.REGISTRATION.REQUEST.messages[code], state || 'REJECTED', terminal === true);
}
function RegistrationRequestService_bytes(text) { return Utilities.newBlob(text).getBytes().length; }
function RegistrationRequestService_hash(payload) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(payload), Utilities.Charset.UTF_8)
    .map(function(value) { return ('0' + ((value + 256) % 256).toString(16)).slice(-2); }).join('');
}

/**
 * Короткая критическая секция общих метаданных, никогда не ждёт ScriptLock.
 * Владелец задаётся явно; используется userinfo.email из подготовленного манифеста.
 * Чтения Google Sheets здесь не требуются.
 */
function RegistrationRequestService_guard(action, diagnostic) {
  const config = CONFIG.REGISTRATION.REQUEST;
  RegistrationDiagnostics_diagnosticCall(diagnostic, 'owner.effectiveUser', 'EFFECTIVE_USER_READ_FAILED', function() {
    const effective = Session.getEffectiveUser().getEmail();
    if (!config.executionOwnerEmail || effective.toLowerCase() !== config.executionOwnerEmail.toLowerCase()) {
      throw RegistrationDiagnostics_error('OWNER_CONFIG', config.messages.OWNER_CONFIG);
    }
  });
  const lock = RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestLock.acquire', 'REQUEST_LOCK_FAILED', function() {
    const acquired = LockService.getUserLock();
    if (!acquired.tryLock(config.admissionTimeoutMs)) throw RegistrationDiagnostics_error('ADMISSION_BUSY', config.messages.LOCK_WAITING);
    return acquired;
  });
  try {
    const snapshot = RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestProperties.read', 'SCRIPT_PROPERTIES_READ_FAILED', function() {
      const props = PropertiesService.getScriptProperties();
      return { props: props, all: props.getProperties() };
    });
    return RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestState.handler', 'REQUEST_STATE_HANDLING_FAILED', function() {
      return action(snapshot.props, snapshot.all);
    });
  } finally {
    RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestLock.release', 'REQUEST_LOCK_RELEASE_FAILED', function() { lock.releaseLock(); });
  }
}
function RegistrationRequestService_parseState(value, diagnostic, allowMissing) {
  return RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestState.parse', 'REQUEST_STATE_PARSE_FAILED', function() {
    const record = JSON.parse(value);
    if (record === null && !allowMissing) throw new TypeError('Запись состояния пуста.');
    return record;
  });
}
function RegistrationRequestService_records(all, diagnostic) {
  const prefix = CONFIG.REGISTRATION.REQUEST.prefix;
  return Object.keys(all).filter(function(key) { return key.indexOf(prefix) === 0; }).map(function(key) {
    const record = RegistrationRequestService_parseState(all[key], diagnostic, false);
    const terminal = ['COMPLETED', 'REJECTED', 'ROLLED_BACK', 'RECOVERY_CONFIRMED'];
    const known = terminal.concat(['RUNNING', 'WAITING', 'WRITING', 'UNKNOWN', 'RECOVERY_REQUIRED']);
    if (!record.id || !record.monitor || !known.includes(record.state) ||
        terminal.includes(record.state) && (!record.result || record.result.registrationRequestId !== record.id) ||
        !terminal.includes(record.state) && record.result) {
      throw RegistrationDiagnostics_error('STATE_CORRUPTED', CONFIG.REGISTRATION.REQUEST.messages.STATE_CORRUPTED);
    }
    return { key: key, record: record };
  });
}
function RegistrationRequestService_store(props, all, record, diagnostic) {
  const config = CONFIG.REGISTRATION.REQUEST, key = config.prefix + record.id, text = JSON.stringify(record);
  const next = Object.assign({}, all); next[key] = text;
  if (RegistrationRequestService_bytes(text) > config.maxRecordBytes || RegistrationRequestService_bytes(JSON.stringify(next)) > config.maxStoreBytes) {
    throw RegistrationDiagnostics_error('STATE_CAPACITY', config.messages.STATE_CAPACITY);
  }
  // Состояние и итог запроса находятся в одном свойстве. Подробности крупного отказа хранятся отдельно.
  RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestState.save', 'SCRIPT_PROPERTIES_WRITE_FAILED', function() {
    props.setProperty(key, text);
  });
}

function RegistrationRequestService_resultPrefix(id) {
  return CONFIG.REGISTRATION.REQUEST.resultPrefix + id + '_';
}

/** Сначала сохраняет терминальный отказ, затем полные подробности при наличии места. */
function RegistrationRequestService_storeLargeRejection(props, all, record, diagnostic) {
  const config = CONFIG.REGISTRATION.REQUEST, full = record.result;
  const summary = RegistrationService_failure(record.id, full.code, config.messages.REJECTION_DETAILS_LIMITED, 'REJECTED', true);
  if (Array.isArray(full.details)) {
    const groups = new Map();
    full.details.forEach(function(detail) {
      if (!groups.has(detail.reason)) groups.set(detail.reason, { reason: detail.reason, message: detail.message, count: 0 });
      groups.get(detail.reason).count++;
    });
    summary.details = Array.from(groups.values());
    summary.detailsLimited = true;
  }
  record.result = summary;
  const prefix = RegistrationRequestService_resultPrefix(record.id), chunks = {};
  const parts = RecoveryService_parts(JSON.stringify(full));
  parts.forEach(function(part, index) { chunks[prefix + index] = part; });
  record.resultParts = { count: parts.length, hash: RegistrationRequestService_hash(full) };
  const key = config.prefix + record.id;
  const next = Object.assign({}, all, chunks, { [key]: JSON.stringify(record) });
  if (RegistrationRequestService_bytes(JSON.stringify(next)) > config.maxStoreBytes) delete record.resultParts;
  RegistrationRequestService_store(props, all, record, diagnostic);
  if (!record.resultParts) return summary;
  try {
    props.setProperties(chunks, false);
    return full;
  } catch (error) {
    // Отказ записи подробностей не отменяет сохранённый отказ и не удерживает Монитор.
    return summary;
  }
}

function RegistrationRequestService_savedResult(record, all) {
  if (!record.resultParts) return record.result;
  const prefix = RegistrationRequestService_resultPrefix(record.id), parts = [];
  for (let index = 0; index < record.resultParts.count; index++) {
    const part = all[prefix + index];
    if (typeof part !== 'string') return record.result;
    parts.push(part);
  }
  try {
    const full = JSON.parse(parts.join(''));
    if (RegistrationRequestService_hash(full) === record.resultParts.hash) return full;
  } catch (error) {
    // При неполных или повреждённых подробностях доступен терминальный итог.
  }
  return record.result;
}

function RegistrationRequestService_expireOrphans(props, all, currentId, diagnostic) {
  RegistrationRequestService_records(all, diagnostic).forEach(function(item) {
    if (item.record.id !== currentId && item.record.state === 'WRITING' && item.record.leaseUntil <= Date.now()) {
      item.record.state = 'UNKNOWN'; item.record.nonce = null;
      RegistrationRequestService_store(props, all, item.record, diagnostic);
      all[item.key] = JSON.stringify(item.record);
    }
  });
}
function RegistrationRequestService_waiting(payload, records) {
  const config = CONFIG.REGISTRATION.REQUEST;
  const registration = records.some(function(item) {
    return item.record.state === 'WRITING' && item.record.leaseUntil > Date.now();
  });
  const result = RegistrationService_failure(payload.registrationRequestId, 'LOCK_BUSY',
    registration ? config.messages.WAITING : config.messages.LOCK_WAITING, 'WAITING', false);
  result.retryable = true;
  result.waitingForRegistration = registration;
  return result;
}

/** Атомарный допуск по всему Монитору, а не только пользователю кнопки. */
function RegistrationRequestService_admit(input, diagnostic) {
  if (diagnostic) diagnostic.stage = 'validatePackage';
  const config = CONFIG.REGISTRATION.REQUEST;
  const payload = RegistrationDiagnostics_diagnosticCall(diagnostic, 'validatePackage', 'REQUEST_VALIDATION_FAILED', function() {
    return RegistrationService_payload(input);
  });
  if (diagnostic) diagnostic.stage = 'admission';
  if (typeof payload.monitorSpreadsheetId !== 'string' || !/^[a-zA-Z0-9_-]{8,160}$/.test(payload.monitorSpreadsheetId) ||
      !Number.isSafeInteger(payload.requestedAt) || payload.requestedAt > Date.now() + config.clockToleranceMs) {
    return { result: RegistrationRequestService_failure(payload, 'REQUEST_METADATA', 'UNKNOWN') };
  }
  const hash = RegistrationDiagnostics_diagnosticCall(diagnostic, 'admission.fingerprint', 'REQUEST_FINGERPRINT_FAILED', function() {
    return RegistrationRequestService_hash(payload);
  });
  const bytes = RegistrationDiagnostics_diagnosticCall(diagnostic, 'admission.packetSize', 'REQUEST_SIZE_CHECK_FAILED', function() {
    return RegistrationRequestService_bytes(JSON.stringify(payload));
  });
  if (bytes > config.maxPacketBytes) {
    return { result: RegistrationRequestService_failure(payload, 'STATE_CAPACITY', 'REJECTED', true) };
  }
  return RegistrationRequestService_guard(function(props, all) {
    const records = RegistrationRequestService_records(all, diagnostic), saved = records.find(function(item) { return item.record.id === payload.registrationRequestId; });
    const record = saved && saved.record;
    if (record) {
      if (record.hash !== hash || record.monitor !== payload.monitorSpreadsheetId) {
        return { result: RegistrationRequestService_failure(payload, 'REQUEST_REUSE', 'REJECTED', true) };
      }
      if (record.result) return { result: RegistrationRequestService_savedResult(record, all) };
    }
    RegistrationRequestService_expireOrphans(props, all, payload.registrationRequestId, diagnostic);
    if (RecoveryService_blocked(all)) {
      return { result: RegistrationRequestService_failure(payload, 'RECOVERY_REQUIRED', 'RECOVERY_REQUIRED') };
    }
    if (record) {
      if (record.state === 'RECOVERY_REQUIRED' || record.state === 'UNKNOWN') {
        return { result: RegistrationRequestService_failure(payload, record.state, record.state) };
      }
      if (record.state === 'WRITING' && record.leaseUntil <= Date.now()) {
        record.state = 'UNKNOWN'; record.nonce = null;
        RegistrationRequestService_store(props, all, record, diagnostic);
        return { result: RegistrationRequestService_failure(payload, 'UNKNOWN', 'UNKNOWN') };
      }
      if ((record.state === 'RUNNING' || record.state === 'WRITING') && record.leaseUntil > Date.now()) {
        return { result: RegistrationRequestService_waiting(payload, records) };
      }
    } else {
      if (Date.now() - payload.requestedAt > config.maxInitialAgeMs) {
        return { result: RegistrationRequestService_failure(payload, 'REQUEST_EXPIRED', 'UNKNOWN') };
      }
      if (records.some(function(item) {
        return item.record.monitor === payload.monitorSpreadsheetId && !item.record.result;
      })) return { result: RegistrationRequestService_failure(payload, 'MONITOR_BUSY', 'REJECTED', true) };
    }
    // Терминальные результаты удаляются только после окна допустимой первичной отправки.
    records.forEach(function(item) {
      if (item.record.result && item.record.expiresAt < Date.now() &&
          item.record.requestedAt + config.maxInitialAgeMs < Date.now() &&
          !all[CONFIG.REGISTRATION.RECOVERY.prefix + item.record.id]) {
        if (item.record.resultParts) {
          const prefix = RegistrationRequestService_resultPrefix(item.record.id);
          Object.keys(all).filter(function(key) { return key.indexOf(prefix) === 0; }).forEach(function(key) {
            RegistrationRequestService_delete(props, all, key, diagnostic);
          });
        }
        RegistrationRequestService_delete(props, all, item.key, diagnostic);
      }
    });
    const nonce = RegistrationDiagnostics_diagnosticCall(diagnostic, 'admission.attemptId', 'REQUEST_ATTEMPT_ID_FAILED', function() {
      return Utilities.getUuid();
    });
    const context = { id: payload.registrationRequestId, monitor: payload.monitorSpreadsheetId, nonce: nonce, hash: hash };
    RegistrationRequestService_store(props, all, { id: context.id, monitor: context.monitor, requestedAt: payload.requestedAt,
      hash: hash, nonce: context.nonce, state: 'RUNNING', leaseUntil: Date.now() + config.activityMs }, diagnostic);
    return { payload: payload, context: context };
  }, diagnostic);
}

function RegistrationRequestService_delete(props, all, key, diagnostic) {
  RegistrationDiagnostics_diagnosticCall(diagnostic, 'requestState.cleanup', 'SCRIPT_PROPERTIES_CLEANUP_FAILED', function() {
    props.deleteProperty(key);
  });
  delete all[key];
}

/** Последняя проверка владения и долговечная отметка до первой бизнес-записи. */
function RegistrationRequestService_beforeWrite(context, diagnostic) {
  if (!context) return;
  RegistrationRequestService_guard(function(props, all) {
    const key = CONFIG.REGISTRATION.REQUEST.prefix + context.id;
    const record = RegistrationRequestService_parseState(all[key] || 'null', diagnostic, true);
    if (!record || record.nonce !== context.nonce || record.state !== 'RUNNING') {
      throw RegistrationDiagnostics_error('ATTEMPT_OWNER', CONFIG.REGISTRATION.REQUEST.messages.ATTEMPT_OWNER);
    }
    RegistrationRequestService_expireOrphans(props, all, context.id, diagnostic);
    if (RecoveryService_blocked(all)) {
      throw RegistrationDiagnostics_error('RECOVERY_REQUIRED', CONFIG.REGISTRATION.REQUEST.messages.RECOVERY_REQUIRED);
    }
    // Другой WRITING при уже полученной ScriptLock означает незавершённое подтверждение.
    if (RegistrationRequestService_records(all, diagnostic).some(function(item) { return item.record.id !== context.id && item.record.state === 'WRITING'; })) {
      throw RegistrationDiagnostics_error('COMMIT_PENDING', CONFIG.REGISTRATION.RECOVERY.messages.pending);
    }
    record.state = 'WRITING'; record.writeStarted = true;
    record.leaseUntil = Date.now() + CONFIG.REGISTRATION.REQUEST.activityMs;
    RegistrationRequestService_store(props, all, record, diagnostic);
  }, diagnostic);
}

function RegistrationRequestService_finish(context, result, diagnostic) {
  return RegistrationRequestService_guard(function(props, all) {
    const config = CONFIG.REGISTRATION.REQUEST, key = config.prefix + context.id;
    const record = RegistrationRequestService_parseState(all[key] || 'null', diagnostic, true);
    if (!record || record.nonce !== context.nonce) return RegistrationRequestService_failure({ registrationRequestId: context.id }, 'UNKNOWN', 'UNKNOWN');
    record.nonce = null;
    if (result.state === 'WAITING') {
      record.state = 'WAITING'; record.leaseUntil = 0;
      result = RegistrationRequestService_waiting({ registrationRequestId: context.id }, RegistrationRequestService_records(all, diagnostic));
    } else if (result.code === 'RECOVERY_REQUIRED' && result.state === 'RECOVERY_REQUIRED') {
      record.state = 'RECOVERY_REQUIRED';
    } else if (['COMPLETED', 'REJECTED', 'ROLLED_BACK'].includes(result.state) && result.terminal) {
      const rejectedBeforeWrite = result.state === 'REJECTED' && !record.writeStarted;
      record.state = result.state; record.result = result; record.writeStarted = false;
      record.expiresAt = Date.now() + config.resultRetentionMs;
      if (rejectedBeforeWrite && RegistrationRequestService_bytes(JSON.stringify(record)) > config.maxRecordBytes) {
        return RegistrationRequestService_storeLargeRejection(props, all, record, diagnostic);
      }
    } else {
      record.state = 'UNKNOWN';
      result = RegistrationRequestService_failure({ registrationRequestId: context.id }, 'UNKNOWN', 'UNKNOWN');
    }
    RegistrationRequestService_store(props, all, record, diagnostic);
    return result;
  }, diagnostic);
}

/** Единственная защищённая POST-последовательность; повтор результата не вызывает регистратор. */
function RegistrationRequestService_executeRequest(input, diagnostic) {
  let admitted, businessResult;
  try {
    admitted = RegistrationRequestService_admit(input, diagnostic);
    if (admitted.result) return admitted.result;
    if (diagnostic) diagnostic.stage = 'registration';
    businessResult = RegistrationDiagnostics_attachDiagnostic(RegistrationService_register(admitted.payload, admitted.context, diagnostic), diagnostic);
    const businessStage = diagnostic && diagnostic.stage;
    if (diagnostic) {
      diagnostic.stage = 'requestFinish';
      // Служебное предупреждение успешной записи не является причиной сбоя сохранения результата.
      if (businessResult.status === 'success') delete diagnostic.exception;
    }
    const result = RegistrationRequestService_finish(admitted.context, businessResult, diagnostic);
    if (diagnostic && result.state === businessResult.state && result.code === businessResult.code) {
      diagnostic.stage = businessStage;
    }
    return result;
  } catch (error) {
    const code = RegistrationDiagnostics_expectedErrorCode(error);
    if (diagnostic) {
      diagnostic.causeCode = code || 'ERROR';
      RegistrationDiagnostics_noteException(diagnostic, diagnostic.stage, 'UNEXPECTED_REQUEST_FAILURE', error);
    }
    if (code === 'ADMISSION_BUSY' && !admitted) return RegistrationRequestService_waiting(input, []);
    if (admitted && admitted.context) {
      if (businessResult && businessResult.code === 'RECOVERY_REQUIRED') return businessResult;
      return RegistrationRequestService_failure(input, 'UNKNOWN', 'UNKNOWN');
    }
    if (code && CONFIG.REGISTRATION.REQUEST.messages[code]) {
      return RegistrationRequestService_failure(input, code, 'REJECTED', false);
    }
    throw error;
  }
}
