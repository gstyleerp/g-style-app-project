const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '../src');
const scripts = fs.readdirSync(src, { recursive: true }).filter(name => name.endsWith('.js'))
  .map(name => new vm.Script(fs.readFileSync(path.join(src, name), 'utf8'), { filename: name }));

const displayStamp = '18.12.2026 12:30:00';
const utcStamp = '2026-12-18T10:30:00.000Z';
const mobile = 'МОБИЛЬНЫЙ';
const basic = 'БАЗОВЫЕ СПРАВОЧНИКИ';
const keysByName = {
  'СОТРУДНИКИ': 'directoryEmployees',
  'Материалы по работам': 'directoryMaterials',
  'МАТРИЦА НАВЫКОВ': 'directorySkillsMatrix',
  'МАРКА, МОДЕЛЬ': 'directoryCarModels',
  VIN: 'directoryVin',
  'МОЙКА': 'directoryCarWash',
  'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': 'directoryOpenOrders',
  'СКЛАДСКИЕ ОСТАТКИ': 'directoryStock',
  [basic]: 'directoryPositionsStorage',
  'ЕДИНЫЙ РЕЕСТР': 'registryUnified',
  'РЕЕСТР ДВИЖЕНИЯ МАТЕРИАЛОВ': 'registryMaterialMovements'
};
const washHeaders = [['МОЙКА', '', ''], ['Работы', '', 'Лимит']];

// Exercise the real GET route, registry filtering, employee selection and cache serialization.
function fixture(sources, types = {}, options = {}) {
  const { washRange = "'Мойка'!G2:I11", extraRanges = {}, keys = keysByName, oldEmployees = false } = options;
  const cache = new Map();
  const reads = [];
  const calls = { opens: 0, registry: 0, employeeBatches: 0, writes: [], locked: false, locks: [], logs: [] };
  const put = (key, value, ttl) => {
    calls.writes.push({ key, bytes: Buffer.byteLength(value), ttl });
    cache.set(key, value);
  };
  const scriptCache = {
    get: key => cache.get(key),
    getAll: keys => Object.fromEntries(keys.filter(key => cache.has(key)).map(key => [key, cache.get(key)])),
    put,
    putAll: (values, ttl) => Object.entries(values).forEach(([key, value]) => put(key, value, ttl)),
    removeAll: keys => keys.forEach(key => cache.delete(key))
  };
  const ctx = vm.createContext({
    console: {
      info: message => calls.logs.push(message),
      warn: message => calls.logs.push(message),
      error: message => calls.logs.push(message)
    },
    LockService: { getScriptLock: () => ({
      tryLock(ms) {
        calls.locks.push(ms);
        if (calls.locked) return false;
        calls.locked = true;
        return true;
      },
      releaseLock() { calls.locked = false; }
    }) },
    Utilities: {
      getUuid: require('node:crypto').randomUUID,
      parseDate(local, zone, pattern) {
        assert.equal(zone, 'Europe/Chisinau');
        assert.equal(pattern, 'yyyy-MM-dd HH:mm:ss.SSS');
        const offset = local.startsWith('2026-07') ? '+03:00' : '+02:00';
        return new Date(local.replace(' ', 'T') + offset);
      },
      formatDate(date, zone) {
        const fmt = new Intl.DateTimeFormat('sv-SE', {
          timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
        });
        return fmt.format(date) + date.toISOString().slice(19, 23);
      }
    },
    CacheService: { getScriptCache: () => scriptCache },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: text => ({ setMimeType: () => JSON.parse(text) })
    }
  });
  scripts.forEach(script => script.runInContext(ctx));
  const registry = Object.keys(sources).map(name => {
    const range = name === 'МОЙКА' ? washRange : options.ranges?.[name] ?? `'${name}'!A4:Z`;
    return [name, keys[name] ?? '', options.stamps?.[name] ?? displayStamp, 'book', range, 'target', 'A4', types[name] ?? mobile];
  });
  ctx.DirectoryRepository_readRange = (_, range) => {
    const name = registry.find(row => row[4] === range)?.[0];
    reads.push(name && name !== 'МОЙКА' ? name : range);
    return extraRanges[range] ?? sources[name];
  };
  ctx.DirectoryRepository_getSpreadsheet = () => {
    calls.opens++;
    return {
      getId: () => 'book',
      getSpreadsheetTimeZone: () => 'Europe/Chisinau',
      getSheetByName: () => ({
        getLastRow: () => registry.length + 3,
        getRange: (...args) => {
          if (args[0] === 'A4') return { getRow: () => 4, getColumn: () => 1 };
          assert.deepEqual(args, [4, 1, registry.length, 8]);
          return { getDisplayValues: () => { calls.registry++; return registry; } };
        }
      })
    };
  };
  const headers = ['Имя', 'Gmail', 'Доступ', 'Токен', 'Объём', 'Списание', 'Дни',
    'Статус', 'Лимиты', 'Лимит', 'Накоплено'];
  if (oldEmployees) headers.splice(4, 0, 'Должность');
  const descriptor = oldEmployees ? '{A4:L}, фильтр{I4:I;"Работает"}' : '{A4:K}, фильтр{H4:H;"Работает"}';
  ctx.DirectoryRepository_batchGetValues = (_, ranges) => {
    calls.employeeBatches++;
    if (ranges.length === 2) return [[[mobile, descriptor]], [headers]];
    reads.push('СОТРУДНИКИ');
    return [[headers, ...sources['СОТРУДНИКИ']]];
  };
  const get = (action, params = {}) => ctx.doGet({ parameter: { action, ...params } });
  return { get, reads, cache, registry, calls, ctx, scriptCache, changed: params => get('syncDirectories', params) };
}

test('mobile snapshot uses all eight schemas, filters employees and never loads registries', () => {
  const columns = count => Array.from({ length: count }, (_, i) => String(i + 1));
  const employee = ['Иван', 'user@example.com', ' TRUE ', 'test-token', 'ЛОЖЬ', 'да', '30',
    'Работает', '0', '1 250,005', '-1.235'];
  const { changed, reads, calls } = fixture({
    'СОТРУДНИКИ': [['employee', 'gmail'], employee, columns(11)],
    'Материалы по работам': [['ServiceGroup', 'materialName'], [...columns(4), '5,10', '6.5', '7,456', 'Нет']],
    'МАТРИЦА НАВЫКОВ': [['masterWriteOff', 'defectEnabled'],
      ['1', 'FaLsE', '3', '4', '5', '25%', '7', '8', '9,5 %']],
    'МАРКА, МОДЕЛЬ': [['carBrandModel'], columns(1)],
    VIN: [['Номер', 'VIN', 'Марка'], ['plateNumber', 'vin', 'carBrandModel'], columns(3)],
    'МОЙКА': [...washHeaders, ['1', '', '2']],
    [basic]: [['Директор', 'Склад']],
    'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': [['Заказ', 'Номер', 'VIN'], ['orderNumber', 'plateNumber', 'vin'], columns(4)],
    'СКЛАДСКИЕ ОСТАТКИ': [['Дата прихода'], ['receiptDate'], ['18.12.2026', '0002', ...columns(15).slice(2)]],
    'ЕДИНЫЙ РЕЕСТР': [], 'РЕЕСТР ДВИЖЕНИЯ МАТЕРИАЛОВ': [], 'Другой': []
  }, {}, { ranges: {
    'МАРКА, МОДЕЛЬ': "'Модели'!A3:A",
    VIN: "'VIN'!A2:C",
    'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': "'Заказы'!B2:E"
  } });
  const expected = {
    directoryEmployees: 'employee gmail accessEnabled accessToken showWorkVolume materialWriteOff historyDays status bufferLimitsEnabled bufferLimit bufferAccumulated',
    directoryMaterials: 'ServiceGroup materialName TMCType writeOffType minStockLimit maxStockLimit soundproofingRetail useBuffer',
    directorySkillsMatrix: 'masterWriteOff defectEnabled ServiceGroup Services employee skillPercent carWasherSalary carWashMaterialsCost plannedCarWashMargin',
    directoryCarModels: 'carBrandModel',
    directoryVin: 'plateNumber vin carBrandModel',
    directoryCarWash: 'carWashRequiredService orderLimit',
    directoryOpenOrders: 'orderNumber plateNumber vin carWashRequiredService',
    directoryStock: 'receiptDate lastRecordId materialName supplier NR purchasedQty purchasedCost price comment writtenOffQty writtenOffCost stockQty stockCost storageZone master'
  };
  const expectedValues = {
    directoryEmployees: ['Иван', 'user@example.com', true, 'test-token', false, true, 30, 'Работает', false, 1250.01, -1.24],
    directoryMaterials: ['1', '2', '3', '4', 5.1, 6.5, 7.46, false],
    directorySkillsMatrix: [true, false, '3', '4', '5', 0.25, 7, 8, 0.095],
    directoryCarModels: ['1'],
    directoryVin: ['1', '2', '3'],
    directoryCarWash: ['1', 2],
    directoryOpenOrders: [1, '2', '3', '4'],
    directoryStock: ['2026-12-18', '0002', '3', '4', 5, 6, 7, 8, '9', 10, 11, 12, 13, '14', '15']
  };
  const response = changed();
  assert.equal(response.items.directoryEmployees.sourceRows, undefined);
  assert.equal(response.status, 'success');
  assert.deepEqual(Object.keys(response.items).sort(), Object.keys(expected).sort());
  for (const [id, fields] of Object.entries(expected)) {
    const item = response.items[id];
    assert.equal(item.status, 'success', item.message);
    assert.equal(item.timestamp, utcStamp);
    assert.equal(item.data.length, 1);
    const keys = fields.split(' ');
    assert.deepEqual(Object.keys(item.data[0]), keys);
    assert.deepEqual(Object.values(item.data[0]), expectedValues[id]);
  }
  assert.equal(response.items.directoryEmployees.headers[7], 'Статус');
  const cached = changed({ Monitor_Type: 'СКЛАД' });
  for (const [id, item] of Object.entries(response.items)) {
    assert.equal(item._source, 'sheet');
    assert.deepEqual(cached.items[id], { ...item, _source: 'cache' });
  }
  assert.equal(calls.employeeBatches, 2);
  assert.equal(calls.registry, 2);
  const timestamps = JSON.stringify(Object.fromEntries(Object.keys(expected).map(id => [id, utcStamp])));
  assert.deepEqual(changed({ timestamps }).items, {});
  assert.equal(calls.opens, 2);
  assert.equal(reads.length, 8);
});

test('mobile rows use absolute sheet coordinates, not header text or the first nonempty row', () => {
  const record = ['ABC', 'VIN', 'Model'];
  for (const [range, prefix] of [
    ['A:C', [[], ['Номер', 'VIN'], ['plateNumber', 'vin']]],
    ["'VIN 2'!$A$2:$C$90", [['Номер', 'VIN'], ['plateNumber', 'vin']]],
    ['A3:C', [['plateNumber', 'vin']]],
    ['A4:C', []],
    ['A5:C', []]
  ]) {
    const rows = [...prefix, record];
    const { changed } = fixture({ VIN: rows }, {}, { ranges: { VIN: range } });
    assert.deepEqual(changed().items.directoryVin.data, [
      { plateNumber: 'ABC', vin: 'VIN', carBrandModel: 'Model' }
    ], range);
    assert.equal(changed().items.directoryVin._source, 'cache');
  }
});

test('only directorySkillsMatrix selects the skills range and its timestamp', () => {
  const { changed, reads } = fixture({ Old: [], New: [['masterWriteOff'], ['1']] }, {}, {
    keys: { Old: 'directorySkills', New: 'directorySkillsMatrix' }
  });
  changed();
  assert.deepEqual(changed({ timestamps: '{"directorySkillsMatrix":"2026-12-18T10:30:00.000Z"}' }).items, {});
  assert.deepEqual(reads, ['New']);
  const { items } = changed({ timestamps: '{"directorySkills":"2026-12-18T10:30:00.000Z"}' });
  assert.deepEqual(Object.keys(items), ['directorySkillsMatrix']);
  assert.equal(items.directorySkillsMatrix.data[0].masterWriteOff, true);
  assert.deepEqual(reads, ['New']);
});

test('employee row 6 is applied before filtering', () => {
  const active = name => [name, '', '', '', '', '', '', 'Работает', '', '', ''];
  const rows = [active('row 5'), active('row 6')];
  const { changed } = fixture({ 'СОТРУДНИКИ': rows });
  assert.deepEqual(changed().items.directoryEmployees.data.map(row => row.employee), ['row 6']);
});

test('old employee ranges cannot shift fields even if the last column is empty', () => {
  const row = ['Имя', '', '', '', 'Мастер', '', '', '', 'Работает', '', '', ''];
  const { changed } = fixture({ 'СОТРУДНИКИ': [row] }, {}, { oldEmployees: true });
  const item = changed().items.directoryEmployees;
  assert.equal(item.status, 'error');
  assert.equal(item.timestamp, undefined);
  assert.match(item.message, /11.*12/);
});

test('wash skips both header rows and reads G4:I11 before caching typed rows', () => {
  const rows = [
    ...washHeaders, ['Полировка', '', '4'], ['', '', ''],
    ['Тонировка', '', 0], ...Array.from({ length: 4 }, () => ['', '', '']), ['Шумка', '', '2']
  ];
  const { changed, reads } = fixture({ 'МОЙКА': rows });
  const wash = changed().items.directoryCarWash;
  assert.deepEqual(wash.data, [
    { carWashRequiredService: 'Полировка', orderLimit: 4 }, { carWashRequiredService: 'Тонировка', orderLimit: 0 }, { carWashRequiredService: 'Шумка', orderLimit: 2 }
  ]);
  assert.deepEqual(changed().items.directoryCarWash, { ...wash, _source: 'cache' });
  assert.deepEqual(reads, ["'Мойка'!G2:I11"]);
});

test('wash reads only the fixed table on the registered sheet when the legacy range is wider', () => {
  const source = "'Услуги мойки'!A1:Z";
  const range = "'Услуги мойки'!G2:I11";
  const legacy = [['Другие данные']];
  const { changed, reads } = fixture({ 'МОЙКА': legacy }, {}, {
    washRange: source, extraRanges: { [range]: [...washHeaders, ['Шумка', '', '5']] }
  });
  const wash = changed().items.directoryCarWash;
  assert.equal(changed().items.directoryCarWash._source, 'cache');
  assert.equal(wash.range, range);
  assert.deepEqual(wash.data, [{ carWashRequiredService: 'Шумка', orderLimit: 5 }]);
  assert.deepEqual(reads, [range]);
});

test('column B controls mobile reads independently of names', () => {
  const sources = {
    'Автомобили': [['A', 'B', 'C']], VIN: [], [basic]: [['Директор', 'Склад']],
    'Группы': [], 'Другой': [], 'МОЙКА': [], 'СОТРУДНИКИ': []
  };
  const keys = {
    'Автомобили': ' directoryVin ', VIN: '', [basic]: 'directoryPositionsStorage',
    'Группы': 'directoryWorkGroups', 'Другой': 'constructor', 'МОЙКА': 'directoryUnknown'
  };
  const { get, changed, reads } = fixture(sources, {}, { keys });
  const { items } = changed({ timestamps: '{"directoryVin":"old"}' });
  assert.deepEqual(Object.keys(items), ['directoryVin']);
  assert.equal(items.directoryVin.directory, 'Автомобили');
  assert.deepEqual(items.directoryVin.data, [{ plateNumber: 'A', vin: 'B', carBrandModel: 'C' }]);
  assert.deepEqual(reads, ['Автомобили']);
  assert.equal(get('getTimestamps').timestamps.directoryVin, utcStamp);
});

test('mobile timestamps, monitor filtering, empty cells and invalid requests', () => {
  const { changed, reads } = fixture({
    VIN: [[], ['Номер', 'VIN', 'Марка'], ['  ', ''], [0, false], ['A', 'B', null]],
    'МОЙКА': [...washHeaders, ['', '', '']], 'МАТРИЦА НАВЫКОВ': []
  }, { VIN: 'СКЛАД; мобильный', 'МОЙКА': '', 'МАТРИЦА НАВЫКОВ': 'СКЛАД' }, { ranges: { VIN: 'A2:C' } });
  for (const timestamps of ['{', '[]', 'null']) assert.equal(changed({ timestamps }).status, 'error');
  const first = changed({ timestamps: '{"directoryVin":"2026-12-18T10:30:00.000Z"}', monitorType: 'СКЛАД' });
  assert.deepEqual(Object.keys(first.items), ['directoryVin', 'directoryCarWash']);
  assert.deepEqual(first.items.directoryCarWash.data, []);
  assert.deepEqual(reads, ['VIN', "'Мойка'!G2:I11"]);
  assert.deepEqual(changed({ localization: 'СКЛАД' }).items.directoryVin.data, [
    { plateNumber: '0', vin: 'false', carBrandModel: '' }, { plateNumber: 'A', vin: 'B', carBrandModel: '' }
  ]);
});

test('only frontend GET actions are routed', () => {
  const { get, ctx } = fixture({});
  for (const action of ['getDirectoryData', 'getBatchData', 'getChangedData', 'dispatch', 'registerWarehouse', 'deleteWarehouseOperations']) {
    assert.equal(get(action).error.code, 'UNKNOWN_ACTION');
  }
  assert.equal(ctx.doPost, undefined);
  assert.equal(get('system.hello').success, true);
  assert.deepEqual(get(), get('getTimestamps'));
});

test('percentages preserve precision; empty typed cells are null, not zero or false', () => {
  const rows = [
    [' TRUE ', 'истина', 'TRUE', '  text  ', '007', '0,01%', '1\u00a0234,995', '', '0.095'],
    ['НЕТ', 'false', '', null, 'Иван', '12.75%', '0', '-0,005', '100%'],
    ['', ' ', '', '', 'Мария']
  ];
  const { changed } = fixture({ 'МАТРИЦА НАВЫКОВ': [[], ...rows] });
  const { data } = changed().items.directorySkillsMatrix;
  assert.deepEqual(data.map(Object.values), [
    [true, true, 'TRUE', '  text  ', '007', 0.0001, 1235, null, 0.095],
    [false, false, '', '', 'Иван', 0.1275, 0, -0.01, 1],
    [null, null, '', '', 'Мария', null, null, null, null]
  ]);
});

test('calendar days keep their date; numeric IDs and mixed text have distinct contracts', () => {
  const { changed } = fixture({
    'СКЛАДСКИЕ ОСТАТКИ': [[], [], ['29.02.2024', '000123', 'Лён', '', '00045'],
      ['2026-01-01', 'A-7'], ['', '001']],
    'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': [['000123', '000123', '000123'], ['', 'Б-2']]
  });
  const { directoryStock, directoryOpenOrders } = changed().items;
  assert.deepEqual(directoryStock.data.map(r => [r.receiptDate, r.lastRecordId, r.NR]), [
    ['2024-02-29', '000123', 45], ['2026-01-01', 'A-7', null], [null, '001', null]
  ]);
  assert.deepEqual(directoryOpenOrders.data.map(Object.values), [
    [123, '000123', '000123', ''], [null, 'Б-2', '', '']
  ]);
});

test('invalid fields fail only their directory without exposing values, partial rows or timestamps', () => {
  const { changed } = fixture({
    'СОТРУДНИКИ': [[], ['Отпуск'], ['Иван', '', 'maybe', 'secret', '', '', '', 'Работает']],
    'СКЛАДСКИЕ ОСТАТКИ': [[], [], ['01.01.2026'], ['31.02.2026']],
    'Материалы по работам': [[], ['Группа', '', '', '', '1 23,0']],
    'МОЙКА': [...washHeaders, ['Услуга', '', '1.5']],
    'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': [['9007199254740993']],
    VIN: [['001', 'VIN']]
  });
  for (let n = 0; n < 2; n++) {
    const { items } = changed();
    assert.equal(items.directoryVin.status, 'success');
    for (const [id, pattern] of Object.entries({
      directoryEmployees: /строка 7, поле accessEnabled/,
      directoryStock: /строка 7, поле receiptDate/,
      directoryMaterials: /строка 5, поле minStockLimit/,
      directoryCarWash: /строка 4, поле orderLimit/,
      directoryOpenOrders: /строка 4, поле orderNumber/
    })) {
      assert.equal(items[id].status, 'error');
      assert.match(items[id].message, pattern);
      assert.doesNotMatch(items[id].message, /maybe|secret/);
      assert.equal(items[id].timestamp, undefined);
      assert.equal(items[id].data, undefined);
    }
  }
});

test('registry timestamps normalize to UTC; only exact client strings suppress responses', () => {
  for (const [raw, iso] of [
    [displayStamp, utcStamp],
    ['1.07.2026 1:15:00', '2026-06-30T22:15:00.000Z'],
    ['2026-12-18T12:30:00+02:00', utcStamp],
    ['2026-12-18T10:30:00.125Z', '2026-12-18T10:30:00.125Z']
  ]) {
    const { changed, get, reads } = fixture({ VIN: [['A']] }, {}, { stamps: { VIN: raw } });
    assert.equal(changed().items.directoryVin.timestamp, iso);
    assert.deepEqual(changed({ timestamps: JSON.stringify({ directoryVin: iso }) }).items, {});
    assert.equal(changed({ timestamps: JSON.stringify({ directoryVin: ' ' + iso }) }).items.directoryVin._source, 'cache');
    assert.equal(get('getTimestamps').timestamps.directoryVin, iso);
    assert.deepEqual(reads, ['VIN']);
  }
});

test('missing timestamp cannot suppress reads and malformed timestamps are not acknowledged', () => {
  const { changed, reads } = fixture({ VIN: [['A']], 'МОЙКА': [] }, {}, {
    stamps: { VIN: '', 'МОЙКА': '31.02.2026 10:00:00' }
  });
  const { items } = changed({ timestamps: '{"directoryVin":null}' });
  assert.equal(items.directoryVin.timestamp, null);
  assert.equal(items.directoryCarWash.status, 'error');
  assert.equal(items.directoryCarWash.timestamp, undefined);
  assert.deepEqual(reads, ['VIN']);
});

test('unexpected columns do not produce a misleading timestamp', () => {
  const { changed } = fixture({ VIN: [['a', 'b', 'c', 'extra']] });
  const { directoryVin } = changed().items;
  assert.equal(directoryVin.status, 'error');
  assert.equal(directoryVin.timestamp, undefined);
});

test('only mismatched clients consult live settings; one read covers all misses', () => {
  const sources = { VIN: [['old']], 'МАРКА, МОДЕЛЬ': [['X']] };
  const { get, changed, registry, calls, reads } = fixture(sources);
  const known = { timestamps: JSON.stringify({ directoryVin: utcStamp, directoryCarModels: utcStamp }) };
  assert.equal(get('getTimestamps').timestamps.directoryVin, null);
  assert.equal(calls.opens, 0);
  assert.equal(changed(known).items.directoryVin._source, 'sheet'); // cold despite exact client stamp
  assert.equal(calls.registry, 1);
  sources.VIN = [['new']];
  registry[0][2] = '18.12.2026 12:31:00';
  assert.deepEqual(changed(known).items, {});
  assert.equal(calls.opens, 1);
  assert.equal(get('getTimestamps').timestamps.directoryVin, utcStamp);
  const { items } = changed({ timestamps: '{"directoryVin":"old"}' });
  assert.equal(calls.registry, 2);
  assert.equal(items.directoryVin._source, 'sheet');
  assert.equal(items.directoryVin.timestamp, '2026-12-18T10:31:00.000Z');
  assert.equal(items.directoryVin.data[0].plateNumber, 'new');
  assert.equal(items.directoryCarModels._source, 'cache');
  const next = changed(known).items;
  assert.deepEqual(Object.keys(next), ['directoryVin']);
  assert.equal(next.directoryVin._source, 'cache');
  assert.deepEqual(reads, ['VIN', 'МАРКА, МОДЕЛЬ', 'VIN']);
  assert.equal(calls.registry, 3);
  assert.equal(calls.locked, false);
});

test('missing manifest, timestamp, corrupt data or evicted chunk cannot suppress a refresh', () => {
  const text = 'Я😀漢'.repeat(35000);
  const { changed, get, cache, calls, reads } = fixture({ VIN: [[text]] });
  const known = { timestamps: JSON.stringify({ directoryVin: utcStamp }) };
  changed();
  const key = 'SYNC_V1_directoryVin';
  assert.ok(JSON.parse(cache.get(key)).parts >= 4);
  assert.equal(changed().items.directoryVin.data[0].plateNumber, text);
  assert.deepEqual(changed(known).items, {});
  assert.equal(reads.length, 1);
  for (const failure of ['evicted', 'corrupt', 'timestamp', 'manifest']) {
    const header = JSON.parse(cache.get(key));
    const chunk = key + ':' + header.generation + ':1';
    if (failure === 'evicted') cache.delete(chunk);
    if (failure === 'corrupt') cache.set(chunk, '{');
    if (failure === 'timestamp') cache.set(key, JSON.stringify({ ...header, timestamp: null }));
    if (failure === 'manifest') cache.delete(key);
    const before = calls.opens;
    assert.equal(get('getTimestamps').timestamps.directoryVin, null);
    assert.equal(calls.opens, before);
    const item = changed(known).items.directoryVin;
    assert.equal(item._source, 'sheet');
    assert.equal(item.data[0].plateNumber, text);
    assert.equal(calls.opens, before + 1);
  }
  assert.ok(calls.writes.every(write => write.ttl === 21600 && write.bytes <= 96000));
  assert.equal(reads.length, 5);
});

test('minute refresh always reads settings, reloads only changed or missing records and removes disabled IDs', () => {
  const { ctx, reads, calls, registry, get, cache, changed } = fixture({ VIN: [], 'МАРКА, МОДЕЛЬ': [] });
  const tick = ctx.DirectoryService_preloadCache;
  tick();
  const writes = calls.writes.length;
  tick();
  assert.equal(calls.registry, 2);
  assert.equal(calls.writes.length, writes);
  assert.deepEqual(reads, ['VIN', 'МАРКА, МОДЕЛЬ']);
  registry[0][2] = '2026-12-18T11:00:00Z';
  tick();
  assert.equal(get('getTimestamps').timestamps.directoryVin, '2026-12-18T11:00:00.000Z');
  cache.delete('SYNC_V1_directoryCarModels');
  tick();
  assert.deepEqual(reads, ['VIN', 'МАРКА, МОДЕЛЬ', 'VIN', 'МАРКА, МОДЕЛЬ']);
  registry[0][7] = 'СКЛАД';
  tick();
  assert.equal(get('getTimestamps').timestamps.directoryVin, null);
  assert.deepEqual(changed({ timestamps: JSON.stringify({ directoryCarModels: utcStamp }) }).items, {});
  assert.equal(calls.registry, 5);
});

test('trigger installer replaces only the previous preload schedule with everyMinutes(1)', () => {
  const { ctx } = fixture({});
  const operations = [];
  const handler = 'DirectoryService_preloadCache';
  ctx.Logger = { log() {} };
  ctx.ScriptApp = {
    getProjectTriggers: () => [handler, 'other'].map(name => ({ getHandlerFunction: () => name })),
    deleteTrigger: trigger => operations.push(['delete', trigger.getHandlerFunction()]),
    newTrigger: name => ({ timeBased: () => ({ everyMinutes: n => ({
      create: () => operations.push(['create', name, n])
    }) }) })
  };
  ctx.Admin_createPreloadCacheTrigger();
  assert.deepEqual(operations, [['delete', handler], ['create', handler, 1]]);
});

test('source and registry failures preserve the last good version without acknowledging a new stamp', () => {
  const { ctx, changed, get, registry, calls } = fixture({ VIN: [], 'МАРКА, МОДЕЛЬ': [] });
  changed();
  registry[0][2] = '2026-12-18T11:00:00Z';
  ctx.DirectoryRepository_readRange = () => { throw new Error('private data'); };
  const { items } = changed();
  assert.equal(items.directoryVin._source, 'cache');
  assert.equal(items.directoryVin.timestamp, utcStamp);
  assert.equal(get('getTimestamps').timestamps.directoryVin, utcStamp);
  assert.equal(items.directoryCarModels._source, 'cache');
  ctx.DirectoryRepository_getSpreadsheet = () => { throw new Error('unavailable'); };
  assert.deepEqual(changed().items, items);
  assert.throws(ctx.DirectoryService_preloadCache, /unavailable/);
  assert.doesNotMatch(calls.logs.join(' '), /private data/);
  assert.equal(calls.locked, false);
});

test('missing registry stamp or failed cache writes never acknowledge a version', () => {
  const { changed, get, reads, registry, scriptCache } = fixture({ VIN: [] }, {}, { stamps: { VIN: '' } });
  assert.equal(changed().items.directoryVin.timestamp, null);
  assert.equal(changed().items.directoryVin._source, 'sheet');
  registry[0][2] = displayStamp;
  scriptCache.putAll = () => { throw new Error('quota'); };
  assert.equal(changed().items.directoryVin._source, 'sheet');
  assert.equal(get('getTimestamps').timestamps.directoryVin, null);
  assert.equal(changed({ timestamps: JSON.stringify({ directoryVin: utcStamp }) }).items.directoryVin._source, 'sheet');
  assert.equal(reads.length, 4);
});

test('a concurrent refill is rechecked before reading any sheets', () => {
  const { ctx, changed, cache, calls, reads } = fixture({ VIN: [['A']] });
  changed();
  const ready = new Map(cache);
  cache.clear();
  let released = false;
  ctx.LockService.getScriptLock = () => ({
    tryLock(ms) {
      assert.equal(ms, 0);
      ready.forEach((value, key) => cache.set(key, value));
      return true;
    },
    releaseLock() { released = true; }
  });
  assert.deepEqual(changed({ timestamps: JSON.stringify({ directoryVin: utcStamp }) }).items, {});
  assert.equal(released, true);
  assert.equal(calls.opens, 1);
  assert.deepEqual(reads, ['VIN']);
});

test('GET and a second trigger during employee refresh never wait or disturb the writer', () => {
  const employee = name => [name, '', '', 'private-token', '', '', '', 'Работает', '', '', ''];
  const sources = { 'СОТРУДНИКИ': [[], employee('old')], VIN: [] };
  const { ctx, changed, registry, calls, get, cache, scriptCache } = fixture(sources);
  changed();
  calls.logs.length = 0;
  const key = 'SYNC_V1_directoryEmployees';
  const previous = JSON.parse(cache.get(key));
  const oldChunk = key + ':' + previous.generation + ':0';
  sources['СОТРУДНИКИ'][1] = employee('new');
  registry[0][2] = '2026-12-18T11:00:00Z';
  const read = ctx.DirectoryRepository_batchGetValues;
  const during = {};
  ctx.DirectoryRepository_batchGetValues = (book, ranges) => {
    if (ranges.length === 2) {
      ctx.DirectoryService_preloadCache();
      during.response = changed({ timestamps: JSON.stringify({ directoryVin: utcStamp }) });
      during.locked = calls.locked;
      during.registry = calls.registry;
    }
    return read(book, ranges);
  };
  const putAll = scriptCache.putAll;
  scriptCache.putAll = (parts, ttl) => {
    putAll(parts, ttl);
    during.stamp = get('getTimestamps').timestamps.directoryEmployees;
    during.previousAvailable = cache.has(oldChunk);
  };
  ctx.DirectoryService_preloadCache();
  assert.equal(during.locked, true);
  assert.equal(during.registry, 2);
  assert.deepEqual(Object.keys(during.response.items), ['directoryEmployees']);
  const old = during.response.items.directoryEmployees;
  assert.equal(old._source, 'cache');
  assert.equal(old.data[0].employee, 'old');
  assert.equal(during.stamp, utcStamp);
  assert.equal(during.previousAvailable, true);
  assert.equal(cache.has(oldChunk), false);
  assert.equal(calls.locked, false);
  assert.deepEqual(calls.locks, [0, 0, 0, 0]);
  assert.equal(calls.employeeBatches, 4);
  assert.equal(get('getTimestamps').timestamps.directoryEmployees, '2026-12-18T11:00:00.000Z');
  assert.equal(changed().items.directoryEmployees.data[0].employee, 'new');
  for (const stage of ['settings and headers', 'data', 'map', 'cache write', 'refresh']) {
    assert.ok(calls.logs.some(line => line.startsWith('directoryEmployees ' + stage + ': ') && line.endsWith(' ms')));
  }
  assert.doesNotMatch(calls.logs.join(' '), /private-token/);
});

test('busy GET reads only missing sources and never publishes over a concurrent writer', () => {
  const { changed, ctx, registry, calls, reads, cache } = fixture({ VIN: [['old']], 'МАРКА, МОДЕЛЬ': [] });
  changed();
  registry[0][2] = '2026-12-18T11:00:00Z';
  cache.delete('SYNC_V1_directoryCarModels');
  const before = new Map(cache);
  calls.locked = true;
  const { items } = changed();
  assert.equal(items.directoryVin._source, 'cache');
  assert.equal(items.directoryCarModels._source, 'sheet');
  assert.deepEqual(reads, ['VIN', 'МАРКА, МОДЕЛЬ', 'МАРКА, МОДЕЛЬ']);
  assert.deepEqual(cache, before);
  cache.clear();
  assert.equal(changed().items.directoryVin._source, 'sheet');
  assert.equal(cache.size, 0);
  assert.equal(calls.locked, true);
  calls.locked = false;
  ctx.DirectoryService_preloadCache();
  assert.equal(changed().items.directoryVin._source, 'cache');
});

test('failed and incomplete writes never replace a complete generation; next tick retries', () => {
  const { ctx, changed, get, registry, scriptCache, calls } = fixture({ VIN: [['A']] });
  changed();
  const putAll = scriptCache.putAll;
  const put = scriptCache.put;
  registry[0][2] = '2026-12-18T11:00:00Z';
  for (const failure of ['payload', 'partial', 'manifest', 'dropped']) {
    scriptCache.putAll = ['manifest', 'dropped'].includes(failure) ? putAll : () => {
      if (failure === 'payload') throw new Error('quota');
    };
    scriptCache.put = (key, value, ttl) => {
      if (failure === 'manifest') throw new Error('manifest failure');
      if (failure !== 'dropped') put(key, value, ttl);
    };
    ctx.DirectoryService_preloadCache();
    assert.equal(get('getTimestamps').timestamps.directoryVin, utcStamp);
    assert.equal(calls.locked, false);
  }
  scriptCache.put = put;
  ctx.DirectoryService_preloadCache();
  assert.equal(get('getTimestamps').timestamps.directoryVin, '2026-12-18T11:00:00.000Z');
});

test('missing index is rebuilt without reloading complete records; empty registry can recover', () => {
  const { changed, cache, registry, calls, reads } = fixture({ VIN: [] });
  const row = registry.pop();
  assert.deepEqual(changed().items, {});
  registry.push(row);
  assert.equal(changed().items.directoryVin._source, 'sheet');
  cache.delete('SYNC_V1_active');
  const known = { timestamps: JSON.stringify({ directoryVin: utcStamp }) };
  assert.deepEqual(changed(known).items, {});
  assert.deepEqual(changed(known).items, {});
  assert.equal(calls.opens, 3);
  assert.deepEqual(reads, ['VIN']);
});
