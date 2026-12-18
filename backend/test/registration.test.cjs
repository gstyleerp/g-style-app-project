const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const src = path.join(__dirname, '../src');
const scripts = fs.readdirSync(src, { recursive: true }).filter(name => name.endsWith('.js'))
  .map(name => new vm.Script(fs.readFileSync(path.join(src, name), 'utf8'), { filename: name }));

function fixture() {
  const values = { WEB_APP_TOKEN: 'shared-secret', STOCK_DELETE_WAREHOUSE_TOKEN: 'monitor-secret' };
  const props = {
    getProperties: () => ({ ...values }),
    getProperty: key => values[key] ?? null,
    setProperty: (key, value) => { values[key] = value; },
    setProperties: entries => Object.assign(values, entries),
    deleteProperty: key => { delete values[key]; }
  };
  function lock() {
    let held = false;
    return {
      tryLock: () => !held && (held = true),
      hasLock: () => held,
      releaseLock: () => { held = false; }
    };
  }
  const userLock = lock(), scriptLock = lock();
  const logs = [], writes = [], mail = [], invalidated = [];
  const ctx = vm.createContext({
    console: { log: value => logs.push(value), error: value => logs.push(value) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: text => ({ setMimeType: type => { assert.equal(type, 'json'); return JSON.parse(text); } })
    },
    PropertiesService: { getScriptProperties: () => props },
    LockService: { getScriptLock: () => scriptLock, getUserLock: () => userLock },
    Session: { getEffectiveUser: () => ({ getEmail: () => config.REGISTRATION.REQUEST.executionOwnerEmail }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (algorithm, input) => Array.from(crypto.createHash(algorithm).update(input).digest()),
      newBlob: text => ({ getBytes: () => Buffer.from(text) }), getUuid: crypto.randomUUID,
      formatDate: () => '2026-01-02-12-00-00'
    },
    SpreadsheetApp: { openById: id => ({ getId: () => id }), flush() {} },
    CacheService: { getScriptCache: () => ({ removeAll: keys => invalidated.push(...keys) }) },
    MailApp: { sendEmail: message => mail.push(message) }
  });
  scripts.forEach(script => script.runInContext(ctx));
  const config = vm.runInContext('CONFIG', ctx);
  const { SERVER, DELETE, STOCK } = config.REGISTRATION;
  const url = id => 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
  const admin = [[]];
  for (const [key, spec] of Object.entries(SERVER.registries)) {
    const id = key === 'ER' ? STOCK.spreadsheetId : key === 'RDM' ? 'rdm-book' : config.SPREADSHEET.ID;
    admin[spec.index] = ['', '', url(id), "'" + spec.sheet + "'!" + (spec.col === 2 ? 'B4' : 'A4'), 4];
  }
  ctx.RegistrationRepository_values = (_, ranges) => ranges.map(range =>
    range === SERVER.adminRange ? admin : range.endsWith('!B1') ? [[4]] : []);
  ctx.RegistrationRepository_sheetsApi = (id, suffix, body) => {
    if (suffix === ':getByDataFilter') return {
      sheets: Object.values(SERVER.registries).map(({ sheet }, i) => ({
        properties: { title: sheet, sheetId: i, gridProperties: { rowCount: 100, columnCount: 60 } }
      }))
    };
    if (suffix === '/values:batchUpdate') {
      writes.push(body);
      return { spreadsheetId: id, responses: body.data.map(({ range, values }) => ({
        updatedRange: range, updatedRows: values.length, updatedColumns: values[0].length,
        updatedCells: values.length * values[0].length
      })) };
    }
    throw Error('Unexpected Sheets call: ' + suffix);
  };
  const post = body => ctx.doPost({ postData: { contents: JSON.stringify(body) } });
  const register = payload => post({ action: 'registerWarehouse', token: values.WEB_APP_TOKEN, payload });
  const remove = payload => post({ action: 'deleteWarehouseOperations', token: values.WEB_APP_TOKEN, payload });
  const monitorSpreadsheetId = DELETE.monitors.WAREHOUSE.id;
  const requestId = crypto.randomUUID();
  const deletion = { source: 'WAREHOUSE', requestId, monitorSpreadsheetId,
    monitorToken: values.STOCK_DELETE_WAREHOUSE_TOKEN, selected: { 'РДМ': ['op-1', 'op-1'] } };
  const payload = { version: 1, registrationRequestId: requestId, monitorSpreadsheetId, requestedAt: Date.now(),
    mode: 'РЕГИСТРАЦИЯ', portals: { RDM: [['op-1', ...Array(17).fill('')]] } };
  return { ctx, config, values, logs, writes, mail, invalidated, register, remove, post, payload, deletion };
}

test('GET and standard POST contracts remain separate from authenticated Monitor actions', () => {
  const { ctx, post, logs, payload, remove, deletion } = fixture();
  assert.equal(ctx.doGet({ parameter: { action: 'system.hello' } }).success, true);
  assert.equal(ctx.doPost({ postData: { contents: '{' } }).error.code, 'BAD_REQUEST');
  assert.equal(post({ action: 'other' }).error.code, 'UNKNOWN_ACTION');
  assert.equal(post({ action: 'constructor', token: 'shared-secret' }).code, 'ACTION');
  ctx.SpreadsheetApp.openById = () => assert.fail('Unexpected business access');
  for (const action of ['registerWarehouse', 'deleteWarehouseOperations']) {
    const reply = post({ action, payload, token: 'bad-secret' });
    assert.equal(reply.code, 'AUTH');
    assert.equal(reply.registrationRequestId, undefined);
  }
  assert.equal(remove({ ...deletion, monitorToken: 'wrong' }).code, 'DELETE_MONITOR');
  assert.equal(remove({ ...deletion, selected: {} }).code, 'DELETE_REQUEST');
  assert.doesNotMatch(logs.join(''), /secret|wrong/);
  assert.equal(ctx.Admin_readinessConfigIssues().length, 0);
});

test('registration: saved result prevents repeat writes; changed request is rejected', () => {
  const { register, payload, writes } = fixture();
  const result = register(payload);
  assert.equal(result.state, 'COMPLETED', JSON.stringify(result));
  assert.deepEqual(result.counts, { RDM: 1 });
  assert.deepEqual(register(payload), result);
  payload.portals.RDM[0][0] = 'op-2';
  assert.equal(register(payload).code, 'REQUEST_REUSE');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].valueInputOption, 'RAW');
});

test('editing: protected source cannot be overwritten', () => {
  const { register, payload, ctx, writes } = fixture();
  payload.mode = 'РЕЖИМ РЕДАКТИРОВАНИЯ';
  payload.portals.RDM[0].push('РДМ');
  const read = ctx.RegistrationRepository_values;
  ctx.RegistrationRepository_values = (id, ranges) => ranges.length === 2 ? [[['op-1']], [[5]]] : read(id, ranges);
  ctx.RegistrationRepository_snapshot = (_, edits) => {
    edits[0].effective = [['op-1', ...Array(16).fill(''), 'Проверено']];
  };
  assert.equal(register(payload).code, 'EDIT_STATUS');
  assert.equal(writes.length, 0);
});

test('stock validation precedes registration and receipt updates stock after the registry', () => {
  const { register, payload, ctx, writes } = fixture();
  ctx.StockRepository_read = () => ({ rows: [], gridRows: 200, nextRow: 5, sheetId: 7 });
  const row = payload.portals.RDM[0];
  Object.assign(row, { 1: 46000, 2: 'Ткань', 4: 'Списание', 6: 'NR1', 7: 2.345 });
  assert.equal(register(payload).code, 'STOCK_VALIDATION');
  assert.equal(writes.length, 0);
  payload.registrationRequestId = crypto.randomUUID();
  row[4] = 'Оприходование';
  assert.equal(register(payload).state, 'COMPLETED');
  assert.equal(writes.length, 2);
  assert.equal(writes[1].data[0].values[0][5], 2.35);
});

test('supplier upsert, publication warning and targeted GET cache invalidation', () => {
  const { ctx, payload, register, invalidated, writes } = fixture();
  payload.portals = { RP: [[' Имя  А ', 'first'], ['Имя А', 'last']] };
  ctx.DirectoryRepository_readRegistryRows = () => [['Реестр Поставщиков', '', '', '', '', '', 'A4', 'Store;Admin']];
  ctx.DirectoryRepository_touchSuppliers = () => { throw Error('unavailable'); };
  const result = register(payload);
  assert.equal(result.state, 'COMPLETED');
  assert.equal(result.warnings[0].stage, 'supplierTimestamp');
  assert.equal(writes[0].data[0].values[0][1], 'last');
  assert.deepEqual(invalidated, ['REGISTRY_V24_ALL', 'REGISTRY_V24_store', 'REGISTRY_V24_admin']);
});

test('known rejection compensates; ambiguous write blocks subsequent operations', () => {
  const { ctx, payload, register, mail, remove, deletion } = fixture();
  let code = 'SHEETS_API';
  ctx.RegistrationRepository_writeBook = () => { throw ctx.RegistrationDiagnostics_error(code, 'failed'); };
  assert.equal(register(payload).state, 'ROLLED_BACK');
  code = 'WRITE_UNKNOWN';
  payload.registrationRequestId = crypto.randomUUID();
  const result = register(payload);
  assert.equal(result.code, 'RECOVERY_REQUIRED');
  assert.equal(result.diagnosticsSaved, true);
  assert.equal(mail.length, 1);
  payload.registrationRequestId = crypto.randomUUID();
  assert.equal(register(payload).code, 'RECOVERY_REQUIRED');
  assert.equal(remove(deletion).code, 'DELETE_PENDING');
});

test('deletion: a lost response resumes from persisted plan without a second write', () => {
  const { ctx, remove, deletion, values, register, payload } = fixture();
  let calls = 0, actual = 'before';
  ctx.DeletionService_prepare = selected => ({
    issues: [], already: [], adjustments: [], layouts: { РДМ: { spreadsheetId: 'rdm-book', sourceColumns: [] } },
    candidates: selected.РДМ.map(id => ({ code: 'РДМ', id, status: '' }))
  });
  ctx.DeletionRepository_compare = () => actual;
  ctx.DeletionRepository_write = () => { calls++; throw Error('lost response'); };
  assert.equal(remove(deletion).code, 'DELETE_PENDING');
  assert.equal(register(payload).code, 'RECOVERY_REQUIRED');
  actual = 'after';
  assert.deepEqual(remove(deletion).results, [{ code: 'РДМ', id: 'op-1', kind: 'deleted' }]);
  assert.equal(calls, 1);
  assert.equal(values.STOCK_DELETE_PENDING_V1, undefined);
});

test('materials publication clears and writes from A5, preserving the row of keys', () => {
  const { ctx } = fixture();
  const changes = [];
  const target = {
    getLastRow: () => 8,
    getRange(...args) {
      if (args[0] === 'A1') return { setValue: () => ({ setNumberFormat() {} }) };
      if (args.length === 1) {
        assert.equal(args[0], 'A5');
        return { getRow: () => 5, getColumn: () => 1 };
      }
      return {
        clearContent: () => changes.push(['clear', ...args]),
        setValues: () => changes.push(['write', ...args])
      };
    }
  };
  const source = { getRange: () => ({ clearContent() {} }) };
  const ss = { getSheetByName: name => name === 'МАТЕРИАЛЫ' ? source : target };
  ctx.MaterialsRepository_publish(ss, 8, [Array(8).fill('value')]);
  assert.deepEqual(changes, [['clear', 5, 1, 4, 8], ['write', 5, 1, 1, 8]]);
});

test('new materials mark only selected groups and rebuild a deduplicated directory', () => {
  const { ctx, payload, register, writes } = fixture();
  payload.portals = { NM: [['Лён', 'м', 1, 2, 'Пошив']] };
  const read = ctx.RegistrationRepository_values;
  ctx.RegistrationRepository_values = (id, ranges) =>
    ranges[0].endsWith('!I3:AK3') ? [[['Пошив', 'Ремонт']]] : read(id, ranges);
  ctx.MaterialsRepository_read = () => ({
    width: 2, groups: ['Пошив', 'Ремонт'], materials: [['Лён', 'м'], ['Лён', 'шт']],
    compatibility: [[true, false], [true, 'TRUE']]
  });
  let published;
  ctx.MaterialsRepository_publish = (_, width, output) => { published = JSON.stringify({ width, output }); };
  ctx.DirectoryRepository_readRegistryRows = () => [];
  const result = register(payload);
  assert.deepEqual(result.warnings, []);
  assert.equal(writes[0].data.length, 3);
  assert.match(writes[0].data[2].range, /!I4/);
  assert.deepEqual(JSON.parse(published), { width: 3, output: [['Пошив', 'Лён', 'м']] });
});

test('deletion reverses only accepted expenses and refuses to overwrite a formula', () => {
  const { ctx } = fixture();
  const values = ['', '', 'Лён', '', '001', 10, '', '', '', 5];
  const row = { row: 5, values, entered: [] };
  const records = ['ЕР', 'РДМ'].map(code => ({
    id: 'op-1', code, name: ' лен ', type: 'Списание', quantity: 1.25, nr: '001'
  }));
  const plan = ctx.DeletionService_stockPlan(records, { rows: [row] });
  const accepted = new Set([ctx.DeletionService_recordKey('ЕР', 'op-1')]);
  assert.equal(ctx.DeletionService_stockTargets(plan.adjustments, accepted)[0].after, 3.75);
  row.entered[9] = { formulaValue: '=5' };
  const protectedPlan = ctx.DeletionService_stockPlan(records, { rows: [row] });
  assert.equal(protectedPlan.rejected.length, 2);
  assert.equal(protectedPlan.adjustments.length, 0);
});

test('deletion reads the published layout, checks guards and changes only the logical status', () => {
  const { ctx, remove, deletion, config } = fixture();
  const options = config.REGISTRATION.DELETE;
  const book = 'rdm-book', sheetName = 'РДМ';
  const fields = options.sourceFields.РДМ;
  const headers = [options.idHeader, options.statusHeader, ...fields, options.registrationDate];
  const schema = { registries: { РДМ: { sheetName, spreadsheetId: book,
    columns: Object.fromEntries(headers.map((name, i) => [name, i + 1])) } } };
  const row = ['op-1', '', 'Прочее', '', '', '', 46000];
  const url = 'https://docs.google.com/spreadsheets/d/' + book + '/edit';
  ctx.RegistrationRepository_values = (_, ranges) => ranges[0] === options.urls
    ? [[[], [url]], [[JSON.stringify(schema)]]] : row.map(value => [[value]]);
  const blocks = [headers, row].map((values, i) => ({
    startRow: i === 0 ? 1 : 3, rowData: [{ values: values.map(value => ({
      userEnteredValue: ctx.RegistrationRepository_rawEntered(value),
      effectiveValue: ctx.RegistrationRepository_rawEntered(value)
    })) }]
  }));
  const requests = [];
  ctx.RegistrationRepository_sheetsApi = (id, suffix, body) => {
    if (suffix === ':getByDataFilter') return { sheets: [{
      properties: { title: sheetName, sheetId: 7, gridProperties: { rowCount: 20, columnCount: 20 } }, data: blocks
    }] };
    requests.push(...body.requests);
    return { spreadsheetId: id, replies: [{}] };
  };
  const result = remove(deletion);
  assert.deepEqual(result.results, [{ code: 'РДМ', id: 'op-1', kind: 'deleted' }]);
  assert.equal(requests.length, 1);
  const edit = requests[0].updateCells;
  assert.equal(edit.start.rowIndex, 3);
  assert.equal(edit.start.columnIndex, 1);
  assert.equal(edit.rows[0].values[0].userEnteredValue.stringValue, 'Удаление');
});

test('edit moves an operation between registries, stripping the source column', () => {
  const { ctx, payload, register, writes, config } = fixture();
  payload.mode = 'РЕЖИМ РЕДАКТИРОВАНИЯ';
  payload.portals.RDM[0].push('ЕР');
  const read = ctx.RegistrationRepository_values;
  ctx.RegistrationRepository_values = (id, ranges) => ranges.length !== 2 ? read(id, ranges)
    : id === 'rdm-book' ? [[], [[4]]] : [[['op-1']], [[5]]];
  ctx.RegistrationRepository_snapshot = (id, edits) => {
    for (const edit of edits) {
      edit.effective = [['op-1', ...Array(50).fill('')]];
      edit.before = [Array(edit.values[0].length).fill(null)];
    }
  };
  const reply = register(payload);
  assert.equal(reply.state, 'COMPLETED', JSON.stringify(reply));
  assert.equal(writes.length, 2);
  assert.equal(writes[0].data[0].values[0].length, 18);
  assert.equal(writes[1].data[0].values[0][0], config.REGISTRATION.SERVER.movedStatus);
});

test('readiness asks Google for registrar permissions before accessing business data', () => {
  const { ctx, logs } = fixture();
  const consent = new Error('Google consent required');
  const manifest = JSON.parse(fs.readFileSync(path.join(src, 'appsscript.json'), 'utf8'));
  ctx.ScriptApp = {
    AuthMode: { FULL: 'FULL' },
    requireScopes(mode, scopes) {
      assert.equal(mode, 'FULL');
      assert.deepEqual([...scopes].sort(), manifest.oauthScopes.filter(s => !s.endsWith('/script.scriptapp')).sort());
      throw consent;
    }
  };
  ctx.SpreadsheetApp.openById = () => assert.fail('Unexpected spreadsheet access');
  assert.throws(() => ctx.Admin_checkRegistrationReadiness(), consent);
  assert.equal(logs.length, 0);
});

test('readiness checks owner, tokens and both routes after consent, without writes', () => {
  const { ctx, config, values, writes, mail } = fixture();
  ctx.ScriptApp = { AuthMode: { FULL: 'FULL' }, requireScopes() {} };
  const url = id => ['https://docs.google.com/spreadsheets/d/' + id + '/edit'];
  ctx.DeletionService_routes = () => ({ urls: [url(config.REGISTRATION.STOCK.spreadsheetId), url('rdm-book')] });
  ctx.DeletionRepository_layout = () => ({});
  const result = ctx.Admin_checkRegistrationReadiness();
  assert.equal(result.status, 'READY', JSON.stringify(result));
  assert.ok(result.checks.every(check => check.status === 'OK'));
  delete values.WEB_APP_TOKEN;
  const missing = ctx.Admin_checkRegistrationReadiness();
  assert.equal(missing.status, 'NOT_READY');
  assert.equal(missing.checks.find(item => item.code === 'TOKEN_PROPERTY').status, 'FAILED');
  ctx.Session.getEffectiveUser = () => ({ getEmail: () => 'other@example.com' });
  const mismatch = ctx.Admin_checkRegistrationReadiness();
  assert.equal(mismatch.checks.find(item => item.code === 'OWNER_MATCH').status, 'FAILED');
  assert.equal(mismatch.checks.find(item => item.code === 'TOKEN_PROPERTY').status, 'SKIPPED');
  assert.equal(writes.length + mail.length, 0);
});
