/**
 * @typedef {Error & {code: string, registrationExpected: boolean, registrationEditIssue?: boolean,
 *   registrationException?: object, details?: object[], registrationEditStockReasons?: object[]}} RegistrationError
 */

/** @return {RegistrationError} Ошибка с машинным кодом без исходных строк или токенов. */
function RegistrationDiagnostics_error(code, message) {
  return Object.assign(new Error(message), { code, registrationExpected: true });
}

function RegistrationDiagnostics_expectedErrorCode(error) {
  return error && error.registrationExpected ? error.code : null;
}

function RegistrationDiagnostics_trace(id) { return { registrationRequestId: id || null, startedAt: Date.now(), stages: [] }; }

function RegistrationDiagnostics_validRequestId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9-]{20,80}$/.test(id);
}

/** Свободный текст исключения используется только для определения безопасной категории. */
function RegistrationDiagnostics_noteException(diagnostic, stage, code, error) {
  if (!diagnostic || diagnostic.exception) return;
  if (error && error.registrationExpected) {
    if (error.registrationException) diagnostic.exception = error.registrationException;
    return;
  }
  const name = error && error.name;
  const types = ['Error', 'Exception', 'TypeError', 'SyntaxError', 'ReferenceError',
    'RangeError', 'URIError', 'EvalError', 'AggregateError'];
  const message = error && typeof error.message === 'string' ? error.message : '';
  let category = 'OTHER';
  if (/authorization is required|required permissions|permission denied|do not have permission|not authorized|insufficient.*scope|нет разрешени|недостаточно прав/i.test(message)) {
    category = 'AUTHORIZATION_REQUIRED';
  } else if (/quota|too many times|limit exceeded|превышен[ао]?\s+(квота|лимит)/i.test(message)) {
    category = 'QUOTA_EXCEEDED';
  } else if (/time.?out|timed out|deadline exceeded|истекло время/i.test(message)) {
    category = 'TIMEOUT';
  } else if (/service unavailable|temporarily unavailable|сервис недоступен/i.test(message)) {
    category = 'SERVICE_UNAVAILABLE';
  }
  diagnostic.exception = { stage: stage, code: code,
    type: types.includes(name) ? name : 'UnknownError', category: category };
}

function RegistrationDiagnostics_diagnosticCall(diagnostic, stage, code, operation) {
  try { return operation(); }
  catch (error) {
    RegistrationDiagnostics_noteException(diagnostic, stage, code, error);
    throw error;
  }
}

/** При переводе исключения API в штатный код сохраняет только безопасную диагностику. */
function RegistrationDiagnostics_errorWithCause(code, message, stage, diagnosticCode, cause) {
  const error = RegistrationDiagnostics_error(code, message), diagnostic = {};
  RegistrationDiagnostics_noteException(diagnostic, stage, diagnosticCode, cause);
  error.registrationException = diagnostic.exception;
  return error;
}

function RegistrationDiagnostics_attachDiagnostic(result, diagnostic) {
  const exception = diagnostic && diagnostic.exception;
  if (!exception || !result || result.status !== 'error' || result.diagnosticCode) return result;
  return Object.assign({}, result, { diagnosticCode: exception.code, diagnosticStage: exception.stage,
    diagnosticCategory: exception.category });
}

/** Для журнала используем только машинный код и сообщения из контролируемых источников. */
function RegistrationDiagnostics_diagnosticError(value) {
  const code = typeof value === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(value) ? value : 'ERROR';
  const messages = {
    AUTH: 'Нет доступа к регистрации.',
    ACTION: 'Неизвестное действие.',
    INVALID_REQUEST: 'Некорректный регистрационный запрос.',
    REQUEST_ID: 'Не задан корректный registrationRequestId.',
    MODE: 'Этот режим регистрации не поддерживается.',
    PAYLOAD: 'Неверная версия, структура или значения регистрационного пакета.',
    EMPTY: 'Нет строк для регистрации.',
    LOCK_BUSY: 'Регистратор занят.',
    ADMIN_CONFIG: 'Неверная настройка назначения реестра.',
    NEXT_ROW: 'Некорректна следующая строка для записи.',
    TARGET_OCCUPIED: 'Область следующей строки для записи уже занята.',
    SHEETS_API: 'Ошибка запроса Sheets API.',
    WRITE_UNKNOWN: 'Не установлен исход запроса записи Sheets API.',
    STOCK_VALIDATION: 'Складские проверки не пройдены.',
    REGISTRATION_ROLLED_BACK: 'Изменения регистрации восстановлены.'
  };
  const requestMessages = CONFIG.REGISTRATION.REQUEST.messages;
  return { code: code, message: messages[code] || requestMessages[code] || 'Ошибка на этапе обработки регистрации.' };
}

function RegistrationDiagnostics_postRefusal(diagnostic, id, result) {
  if (!CONFIG.REGISTRATION.OPTIONS.loggingEnabled) return;
  try {
    const error = RegistrationDiagnostics_diagnosticError(result.code);
    const cause = diagnostic.causeCode && RegistrationDiagnostics_diagnosticError(diagnostic.causeCode);
    const exception = diagnostic.exception;
    const endedAt = Date.now();
    console.log(JSON.stringify({ event: 'registration.post.refused', registrationRequestId: id,
      stage: diagnostic.stage, status: result.status, code: error.code, message: error.message,
      causeCode: cause && cause.code !== error.code ? cause.code : undefined,
      diagnosticCode: exception ? exception.code : result.diagnosticCode,
      diagnosticStage: exception ? exception.stage : result.diagnosticStage,
      diagnosticCategory: exception ? exception.category : result.diagnosticCategory, exceptionType: exception && exception.type,
      startedAt: diagnostic.startedAt, endedAt: endedAt, durationMs: endedAt - diagnostic.startedAt }));
  } catch (ignored) {}
}

function RegistrationDiagnostics_stage(trace, name, fn, rows) {
  const start = Date.now();
  try {
    const result = fn();
    trace.stages.push({ stage: name, status: 'OK', startedAt: start, endedAt: Date.now(),
      durationMs: Date.now() - start, rows: rows || 0 });
    return result;
  } catch (err) {
    RegistrationDiagnostics_noteException(trace.diagnostic, name, CONFIG.REGISTRATION.STAGE_DIAGNOSTICS[name] || 'REGISTRATION_STEP_FAILED', err);
    const error = RegistrationDiagnostics_diagnosticError(RegistrationDiagnostics_expectedErrorCode(err));
    trace.stages.push({ stage: name, status: 'ERROR', startedAt: start, endedAt: Date.now(),
      durationMs: Date.now() - start, rows: rows || 0, code: error.code,
      message: err.registrationEditIssue ? err.message : error.message,
      editStockReasons: err.registrationEditStockReasons });
    throw err;
  }
}
function RegistrationDiagnostics_skip(trace, name) {
  const now = Date.now();
  trace.stages.push({ stage: name, status: 'SKIPPED', startedAt: now, endedAt: now, durationMs: 0, rows: 0 });
}
function RegistrationDiagnostics_emit(trace, result, diagnostic) {
  if (!CONFIG.REGISTRATION.OPTIONS.loggingEnabled) return;
  const stages = ['lock', 'configuration', 'nextRows', 'validation', 'stockControl',
    'recoveryPlan', 'register.ER', 'register.RDM', 'register.RP', 'register.NM',
    'writeControl', 'compensation', 'stockUpdate', 'materialsReference', 'supplierTimestamp', 'webCache', 'finish'];
  stages.forEach(function(name) {
    if (!trace.stages.some(function(s) { return s.stage === name; })) RegistrationDiagnostics_skip(trace, name);
  });
  try { console.log(JSON.stringify({ registrationRequestId: diagnostic ? diagnostic.registrationRequestId : trace.registrationRequestId,
    startedAt: trace.startedAt, endedAt: Date.now(), durationMs: Date.now() - trace.startedAt,
    result: result && result.state, recoveryRanges: trace.recoveryRanges,
    stages: trace.stages })); } catch (ignored) {}
}
