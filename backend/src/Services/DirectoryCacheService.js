/** Only the elected writer publishes cache changes. Readers never wait for it. */
function DirectoryCacheService_parse(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch (error) {
    return null;
  }
}

/** Read the active key list and manifests first, then all payloads in one batch.
 * A timestamp is never trusted without the complete corresponding payload.
 */
function DirectoryCacheService_read(known, employeesOnly = false) {
  const { PREFIX, MAX_PARTS } = CONFIG.DIRECTORIES.CACHE;
  const ids = Object.keys(CONFIG.DIRECTORIES.SYNC.SCHEMAS);
  const requested = employeesOnly ? ['directoryEmployees'] : ids;
  const records = {};
  const cacheKeys = {};
  try {
    const cache = CacheService.getScriptCache();
    const indexKey = PREFIX + 'active';
    const headers = cache.getAll([indexKey, ...requested.map(id => PREFIX + id)]);
    const index = DirectoryCacheService_parse(headers[indexKey]);
    const active = Array.isArray(index) && index.every(id => ids.includes(id)) ? index : null;
    const pending = {};
    const keys = [];
    for (const id of requested) {
      const key = PREFIX + id;
      if (!headers[key]) continue;
      cacheKeys[id] = [key];
      const header = DirectoryCacheService_parse(headers[key]);
      if (!header || !Number.isInteger(header.parts) || header.parts < 1 || header.parts > MAX_PARTS ||
          typeof header.generation !== 'string') continue;
      const parts = DirectoryCacheService_keys(id, header);
      cacheKeys[id].push(...parts);
      if (!header.timestamp) continue;
      pending[id] = { header, parts };
      keys.push(...parts);
    }
    // On the optimistic path, defer large payload reads on a known miss.
    if (known && (!active?.length || active.some(id =>
      !pending[id] || pending[id].header.timestamp !== known[id]))) return null;
    const chunks = keys.length ? cache.getAll(keys) : {};
    for (const [id, { header, parts }] of Object.entries(pending)) {
      if (!parts.every(key => typeof chunks[key] === 'string')) continue;
      const text = parts.map(key => chunks[key]).join('');
      if (text.length !== header.length) continue;
      const record = DirectoryCacheService_parse(text);
      if (record?.status === 'success' && Array.isArray(record.data) && record.timestamp === header.timestamp) {
        // Do not reuse the previous employee schema when the sheet timestamp is unchanged.
        if (id === 'directoryEmployees' && record.headers?.length !==
            CONFIG.DIRECTORIES.SYNC.SCHEMAS.directoryEmployees.FIELDS.length) continue;
        records[id] = record;
      }
    }
    return { records, active, cacheKeys };
  } catch (error) {
    console.warn('Directory cache unavailable: ' + error.name);
    return { records: {}, active: null, cacheKeys: {} };
  }
}

function DirectoryCacheService_keys(id, header) {
  const prefix = CONFIG.DIRECTORIES.CACHE.PREFIX + id + ':' + header.generation + ':';
  return Array.from({ length: header.parts }, (_, index) => prefix + index);
}

/** Count UTF-8 bytes, not JS code units. Never split a surrogate pair. */
function DirectoryCacheService_split(text) {
  const limit = CONFIG.DIRECTORIES.CACHE.CHUNK_BYTES;
  if (text.length * 3 <= limit) return [text];
  const parts = [];
  let start = 0;
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i);
    const size = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (bytes + size > limit) {
      parts.push(text.slice(start, i));
      start = i;
      bytes = 0;
    }
    bytes += size;
    if (size === 4) i++;
  }
  parts.push(text.slice(start));
  return parts;
}

/** Publish a new generation only after its payload. Concurrent readers cannot mix versions. */
function DirectoryCacheService_write(snapshot, id, record) {
  const { PREFIX, TTL_SEC, EMPLOYEE_TTL_SEC, MAX_PARTS } = CONFIG.DIRECTORIES.CACHE;
  const ttl = id === 'directoryEmployees' ? EMPLOYEE_TTL_SEC : TTL_SEC;
  try {
    const cache = CacheService.getScriptCache();
    const text = JSON.stringify(record);
    const parts = DirectoryCacheService_split(text);
    if (parts.length > MAX_PARTS) throw new Error('Directory exceeds cache capacity');
    const header = {
      timestamp: record.timestamp, generation: Utilities.getUuid(), parts: parts.length, length: text.length
    };
    const keys = DirectoryCacheService_keys(id, header);
    const chunks = {};
    keys.forEach((key, index) => { chunks[key] = parts[index]; });
    cache.putAll(chunks, ttl);
    // CacheService may evict parts early. Never point readers at a known incomplete generation.
    const stored = cache.getAll(keys);
    if (!keys.every(key => stored[key] === chunks[key])) {
      cache.removeAll(keys);
      console.warn('Incomplete cache payload: ' + id);
      return;
    }
    const manifest = JSON.stringify(header);
    cache.put(PREFIX + id, manifest, ttl);
    if (cache.get(PREFIX + id) !== manifest) {
      cache.removeAll(keys);
      console.warn('Cache manifest not published: ' + id);
      return;
    }
    // getTimestamps must see a generation published during cold authentication.
    snapshot.records[id] = record;
    // The manifest key is shared between generations. Only retire the previous payload.
    const previous = snapshot.cacheKeys[id]?.slice(1);
    if (previous?.length) cache.removeAll(previous);
  } catch (error) {
    console.warn('Cannot cache ' + id + ': ' + error.name);
  }
}

function DirectoryCacheService_setActive(ids) {
  const { PREFIX, TTL_SEC } = CONFIG.DIRECTORIES.CACHE;
  try {
    CacheService.getScriptCache().put(PREFIX + 'active', JSON.stringify(ids), TTL_SEC);
  } catch (error) {
    console.warn('Cannot cache directory list: ' + error.name);
  }
}

function DirectoryCacheService_remove(snapshot, id) {
  const keys = snapshot.cacheKeys[id];
  if (!keys) return;
  try {
    CacheService.getScriptCache().removeAll(keys);
  } catch (error) {
    console.warn('Cannot invalidate ' + id + ': ' + error.name);
  }
}
