/**
 * Сохраняемая авария и уведомления: текущее поручение §7.
 * Данные пишутся только при аварии. Этот модуль не восстанавливает учётные записи.
 * Административное подтверждение лишь снимает блокировку после ручной проверки.
 */

function RecoveryService_template(template, values) {
  return template.replace(/\{(\w+)\}/g, function(_, key) {
    return values[key] === undefined ? '' : String(values[key]);
  });
}
/** Фрагменты Properties не разрывают пару UTF-16; повторное соединение сохраняет Unicode. */
function RecoveryService_parts(text) {
  const parts = [], size = CONFIG.REGISTRATION.RECOVERY.chunkChars;
  if (size < 2) throw RegistrationDiagnostics_error('STATE_CAPACITY', CONFIG.REGISTRATION.RECOVERY.messages.dataMissing);
  for (let position = 0; position < text.length;) {
    let end = Math.min(text.length, position + size);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xD800 && last <= 0xDBFF) end--;
    parts.push(text.slice(position, end)); position = end;
  }
  return parts;
}
function RecoveryService_markers(all) {
  return Object.keys(all).filter(function(key) {
    return key.indexOf(CONFIG.REGISTRATION.RECOVERY.prefix) === 0;
  });
}
function RecoveryService_blocked(all) {
  if (all[CONFIG.REGISTRATION.DELETE.pendingKey]) return true; // Запись склада ждёт завершения удаления.
  if (!CONFIG.REGISTRATION.RECOVERY.recoveryGlobalBlockEnabled) return false;
  if (RecoveryService_markers(all).length) return true;
  return RegistrationRequestService_records(all).some(function(item) {
    return item.record.state === 'RECOVERY_REQUIRED' ||
      item.record.writeStarted && item.record.state === 'UNKNOWN';
  });
}

/**
 * Сначала аварийный маркер, затем данные и письмо. Отказ письма не снимает маркер.
 * @param {Object} plan Исходный план, включая payload без технического токена POST.
 * @param {Object} trace Измерения и стадии. @param {Object} failure Описание ошибки.
 * @return {Object} Безопасный ответ, запрещающий автоматический повтор.
 */
function RecoveryService_fail(plan, trace, failure) {
  const config = CONFIG.REGISTRATION.RECOVERY, id = plan.registrationRequestId;
  const props = PropertiesService.getScriptProperties(), key = config.prefix + id;
  const ranges = plan.edits.map(function(edit) {
    return { registry: edit.registry, spreadsheetId: edit.spreadsheetId,
      range: RegistrationRepository_range(edit.sheet, edit.row, edit.col, edit.values.length, edit.values[0].length) };
  });
  const marker = { requestId: id, monitor: plan.payload.monitorSpreadsheetId || null,
    at: Utilities.formatDate(new Date(), CONFIG.REGISTRATION.STOCK.timeZone, 'yyyy-MM-dd HH:mm:ss'),
    stage: failure.stage, cause: failure.cause, compensation: failure.compensation,
    ranges: ranges.slice(0, 8), rangeCount: ranges.length,
    dataSaved: false, notification: 'NOT_ATTEMPTED' };
  const result = RegistrationService_failure(id, 'RECOVERY_REQUIRED', config.messages.required, 'RECOVERY_REQUIRED', false);
  result.diagnosticsSaved = false;
  result.recoveryStage = failure.stage;
  result.compensation = failure.compensation;
  // Ключ отдельный для каждого инцидента: отказ одного не удаляет другой.
  try { props.setProperty(key, JSON.stringify(marker)); }
  catch (error) { result.diagnosticCode = 'RECOVERY_MARKER_FAILED'; }
  try {
    const dataKey = config.dataPrefix + id + '_';
    const diagnostic = { payload: plan.payload, failure: failure, ranges: ranges, stages: trace.stages, snapshots: plan.edits };
    let text = JSON.stringify(diagnostic);
    if (RegistrationRequestService_bytes(text) > config.maxDiagnosticBytes) {
      delete diagnostic.snapshots;
      diagnostic.snapshotsOmitted = true;
      text = JSON.stringify(diagnostic);
    }
    if (RegistrationRequestService_bytes(text) > config.maxDiagnosticBytes) {
      diagnostic.ranges = ranges.slice(0, 8);
      diagnostic.rangesOmitted = true;
      diagnostic.stages = [];
      text = JSON.stringify(diagnostic);
    }
    if (RegistrationRequestService_bytes(text) > config.maxDiagnosticBytes) throw RegistrationDiagnostics_error('STATE_CAPACITY', config.messages.dataMissing);
    const chunks = {};
    const parts = RecoveryService_parts(text), count = parts.length;
    parts.forEach(function(part, index) { chunks[dataKey + index] = part; });
    props.setProperties(chunks, false);
    marker.dataSaved = true; marker.parts = count; marker.hash = RegistrationRequestService_hash(diagnostic);
    props.setProperty(key, JSON.stringify(marker));
    result.diagnosticsSaved = true;
  } catch (error) { result.diagnosticCode = 'RECOVERY_DATA_FAILED'; }
  const emailValues = { requestId: id, monitor: marker.monitor, at: marker.at, stage: marker.stage,
    cause: marker.cause, compensation: marker.compensation,
    ranges: ranges.map(function(item) { return item.registry + ' — ' + item.spreadsheetId + ' — ' + item.range; }).join('\n') };
  try {
    if (config.recoveryNotificationEmails.length) {
      MailApp.sendEmail({ to: config.recoveryNotificationEmails.join(','),
        subject: RecoveryService_template(config.subject, emailValues), body: RecoveryService_template(config.body, emailValues) });
      marker.notification = 'SENT';
    } else marker.notification = 'NO_RECIPIENTS';
  } catch (error) { marker.notification = 'FAILED'; }
  try { props.setProperty(key, JSON.stringify(marker)); } catch (ignored) {}
  trace.recoveryRanges = ranges;
  return result;
}

function RecoveryService_owner() {
  const expected = CONFIG.REGISTRATION.REQUEST.executionOwnerEmail.toLowerCase();
  const active = Session.getActiveUser().getEmail().toLowerCase();
  if (!expected || active !== expected || Session.getEffectiveUser().getEmail().toLowerCase() !== expected) {
    throw RegistrationDiagnostics_error('RECOVERY_OWNER', CONFIG.REGISTRATION.RECOVERY.messages.owner);
  }
}
