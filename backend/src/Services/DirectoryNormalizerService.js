/** Convert display values for syncDirectories. Never infer types from text fields. */
function DirectoryNormalizerService_value(value, type) {
  const text = String(value ?? '');
  if (type === 'string' || type === 'mixed') return text;
  const input = text.trim();
  if (!input) return null;

  switch (type) {
    case 'boolean':
      if (/^(true|истина|да|1)$/i.test(input)) return true;
      if (/^(false|ложь|нет|0)$/i.test(input)) return false;
      break;
    case 'date':
      return DirectoryNormalizerService_date(input);
    case 'decimal':
    case 'integer':
    case 'percent': {
      const percent = type === 'percent' && input.endsWith('%');
      const number = percent ? input.slice(0, -1).trimEnd() : input;
      // Only spaces separating complete groups of three are thousands separators.
      if (!/^[+-]?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?$/.test(number)) break;
      const normalized = number.replace(/\s/g, '').replace(',', '.');
      const parsed = Number(percent ? normalized + 'e-2' : normalized);
      if (!Number.isFinite(parsed)) break;
      if (type === 'percent') return parsed;
      if (type === 'decimal') return DirectoryNormalizerService_hundredths(parsed) / 100;
      if (Number.isSafeInteger(parsed) && !/\.\d*[1-9]/.test(normalized)) return parsed;
      break;
    }
  }
  throw new Error('Некорректное значение типа ' + type);
}

/** Calendar days have no time zone. Reject dates that JS would silently roll over. */
function DirectoryNormalizerService_date(input) {
  const local = input.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  const iso = local ? [local[3], local[2].padStart(2, '0'), local[1].padStart(2, '0')].join('-') : input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) !== iso) {
    throw new Error('Некорректная дата');
  }
  return iso;
}

/** Registry display times belong to the settings spreadsheet, not the script or client. */
function DirectoryNormalizerService_timestamp(input, getTimeZone) {
  if (!input) return null;
  const parts = input.match(/^(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/);
  if (!parts || +parts[2] > 23 || +parts[3] > 59 || +parts[4] > 59) {
    throw new Error('Некорректная метка времени');
  }
  const day = DirectoryNormalizerService_date(parts[1]);
  const time = [parts[2].padStart(2, '0'), parts[3], parts[4] || '00'].join(':');
  const millis = (parts[5] || '').padEnd(3, '0');
  if (parts[6]) return new Date(day + 'T' + time + '.' + millis + parts[6]).toISOString();

  const zone = getTimeZone();
  const pattern = 'yyyy-MM-dd HH:mm:ss.SSS';
  const local = day + ' ' + time + '.' + millis;
  const instant = Utilities.parseDate(local, zone, pattern);
  // A non-existent wall time during a DST jump must not become a different timestamp.
  if (Utilities.formatDate(instant, zone, pattern) !== local) throw new Error('Некорректное местное время');
  return instant.toISOString();
}

/** Round decimal ties away from zero without binary multiplication errors. */
function DirectoryNormalizerService_hundredths(value) {
  const match = String(Math.abs(value)).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  const digits = match[1] + (match[2] || '');
  const position = match[1].length + Number(match[3] || 0) + 2;
  const whole = position <= 0 ? '0' : digits.padEnd(position, '0').slice(0, position);
  const scaled = Number(whole) + (Number(digits[position]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(scaled)) throw new Error('Некорректная сумма');
  return value < 0 ? -scaled : scaled;
}
