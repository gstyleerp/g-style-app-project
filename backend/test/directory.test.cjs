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
  const ctx = vm.createContext({
    Utilities: {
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
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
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
  ctx.DirectoryRepository_getSpreadsheet = () => ({
    getId: () => 'book',
    getSpreadsheetTimeZone: () => 'Europe/Chisinau',
    getSheetByName: () => ({
      getLastRow: () => registry.length + 3,
      getRange: (...args) => {
        if (args[0] === 'A4') return { getRow: () => 4, getColumn: () => 1 };
        assert.deepEqual(args, [4, 1, registry.length, 8]);
        return { getDisplayValues: () => registry };
      }
    })
  });
  const headers = ['Имя', 'Gmail', 'Доступ', 'Токен', 'Объём', 'Списание', 'Дни',
    'Статус', 'Лимиты', 'Лимит', 'Накоплено'];
  if (oldEmployees) headers.splice(4, 0, 'Должность');
  const descriptor = oldEmployees ? '{A4:L}, фильтр{I4:I;"Работает"}' : '{A4:K}, фильтр{H4:H;"Работает"}';
  ctx.DirectoryRepository_batchGetValues = (_, ranges) => {
    if (ranges.length === 2) return [[[mobile, descriptor]], [headers]];
    reads.push('СОТРУДНИКИ');
    return [[headers, ...sources['СОТРУДНИКИ']]];
  };
  const get = (action, params = {}) => ctx.doGet({ parameter: { action, ...params } });
  return { get, reads, cache, changed: params => get('getChangedData', params) };
}

test('mobile snapshot uses all eight schemas, filters employees and never loads registries', () => {
  const columns = count => Array.from({ length: count }, (_, i) => String(i + 1));
  const employee = ['Иван', 'user@example.com', ' TRUE ', 'test-token', 'ЛОЖЬ', 'да', '30',
    'Работает', '0', '1 250,005', '-1.235'];
  const { changed, reads } = fixture({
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
  assert.deepEqual(changed({ Monitor_Type: 'СКЛАД' }), response);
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
    const { get, changed } = fixture({ VIN: rows }, {}, { ranges: { VIN: range } });
    assert.deepEqual(changed().items.directoryVin.data, [
      { plateNumber: 'ABC', vin: 'VIN', carBrandModel: 'Model' }
    ], range);
    assert.deepEqual(get('getDirectoryData', { directory: 'VIN' }).data, rows);
  }
});

test('only directorySkillsMatrix selects the skills range and its timestamp', () => {
  const { changed, reads } = fixture({ Old: [], New: [['masterWriteOff'], ['1']] }, {}, {
    keys: { Old: 'directorySkills', New: 'directorySkillsMatrix' }
  });
  assert.deepEqual(changed({ timestamps: '{"directorySkillsMatrix":"2026-12-18T10:30:00.000Z"}' }).items, {});
  assert.deepEqual(reads, []);
  const { items } = changed({ timestamps: '{"directorySkills":"2026-12-18T10:30:00.000Z"}' });
  assert.deepEqual(Object.keys(items), ['directorySkillsMatrix']);
  assert.equal(items.directorySkillsMatrix.data[0].masterWriteOff, true);
  assert.deepEqual(reads, ['New']);
});

test('employee row 6 is applied before filtering, independently of the legacy cache', () => {
  const active = name => [name, '', '', '', '', '', '', 'Работает', '', '', ''];
  const rows = [active('row 5'), active('row 6')];
  for (const mobileFirst of [true, false]) {
    const { get, changed } = fixture({ 'СОТРУДНИКИ': rows });
    if (mobileFirst) changed();
    assert.deepEqual(get('getDirectoryData', { directory: 'СОТРУДНИКИ', Monitor_Type: mobile }).data, rows);
    assert.deepEqual(changed().items.directoryEmployees.data.map(row => row.employee), ['row 6']);
  }
});

test('old employee ranges cannot shift fields even if the last column is empty', () => {
  const row = ['Имя', '', '', '', 'Мастер', '', '', '', 'Работает', '', '', ''];
  const { get, changed } = fixture({ 'СОТРУДНИКИ': [row] }, {}, { oldEmployees: true });
  const original = get('getDirectoryData', { directory: 'СОТРУДНИКИ', Monitor_Type: mobile });
  assert.deepEqual(original.data, [row]);
  const item = changed().items.directoryEmployees;
  assert.equal(item.status, 'error');
  assert.equal(item.timestamp, undefined);
  assert.match(item.message, /11.*12/);
});

test('wash skips both header rows and reads G4:I11 without modifying the cached three columns', () => {
  const rows = [
    ...washHeaders, ['Полировка', '', '4'], ['', '', ''],
    ['Тонировка', '', 0], ...Array.from({ length: 4 }, () => ['', '', '']), ['Шумка', '', '2']
  ];
  const { get, changed, reads } = fixture({ 'МОЙКА': rows });
  const wash = changed().items.directoryCarWash;
  assert.deepEqual(wash.data, [
    { carWashRequiredService: 'Полировка', orderLimit: 4 }, { carWashRequiredService: 'Тонировка', orderLimit: 0 }, { carWashRequiredService: 'Шумка', orderLimit: 2 }
  ]);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, rows);
  assert.deepEqual(changed().items.directoryCarWash, wash);
  assert.deepEqual(reads, ["'Мойка'!G2:I11"]);
});

test('wash reads only the fixed table on the registered sheet when the legacy range is wider', () => {
  const source = "'Услуги мойки'!A1:Z";
  const range = "'Услуги мойки'!G2:I11";
  const legacy = [['Другие данные']];
  const { get, changed, reads } = fixture({ 'МОЙКА': legacy }, {}, {
    washRange: source, extraRanges: { [range]: [...washHeaders, ['Шумка', '', '5']] }
  });
  assert.deepEqual(changed({ timestamps: '{"directoryCarWash":"2026-12-18T10:30:00.000Z"}' }).items, {});
  assert.deepEqual(reads, []);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, legacy);
  const wash = changed().items.directoryCarWash;
  assert.equal(wash.range, range);
  assert.deepEqual(wash.data, [{ carWashRequiredService: 'Шумка', orderLimit: 5 }]);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, legacy);
  assert.deepEqual(reads, [source, range]);
});

test('column B controls mobile reads independently of names and legacy actions', () => {
  const sources = {
    'Автомобили': [['A', 'B', 'C']], VIN: [], [basic]: [['Директор', 'Склад']],
    'Группы': [], 'Другой': [], 'МОЙКА': [], 'СОТРУДНИКИ': []
  };
  const keys = {
    'Автомобили': ' directoryVin ', VIN: '', [basic]: 'directoryPositionsStorage',
    'Группы': 'directoryWorkGroups', 'Другой': 'constructor', 'МОЙКА': 'directoryUnknown'
  };
  const { get, changed, reads } = fixture(sources, {}, { keys });
  assert.deepEqual(changed({ timestamps: '{"directoryVin":"2026-12-18T10:30:00.000Z"}' }).items, {});
  assert.deepEqual(reads, []);
  const { items } = changed({ timestamps: '{"directoryVin":"old"}' });
  assert.deepEqual(Object.keys(items), ['directoryVin']);
  assert.equal(items.directoryVin.directory, 'Автомобили');
  assert.deepEqual(items.directoryVin.data, [{ plateNumber: 'A', vin: 'B', carBrandModel: 'C' }]);
  assert.deepEqual(reads, ['Автомобили']);
  assert.deepEqual(get('getDirectoryData', { directory: basic }).data, sources[basic]);
  const { timestamps } = get('getTimestamps', { Monitor_Type: mobile });
  assert.equal(timestamps.length, Object.keys(sources).length);
  assert.deepEqual(timestamps[0], {
    directory: 'Автомобили', timestamp: displayStamp, tableId: 'book', range: "'Автомобили'!A4:Z",
    targetSheet: 'target', startCell: 'A4', monitorType: mobile
  });
});

test('mobile timestamps, monitor filtering, empty cells and invalid requests', () => {
  const { changed, reads } = fixture({
    VIN: [[], ['Номер', 'VIN', 'Марка'], ['  ', ''], [0, false], ['A', 'B', null]],
    'МОЙКА': [...washHeaders, ['', '', '']], 'МАТРИЦА НАВЫКОВ': []
  }, { VIN: 'СКЛАД; мобильный', 'МОЙКА': '', 'МАТРИЦА НАВЫКОВ': 'СКЛАД' }, { ranges: { VIN: 'A2:C' } });
  for (const timestamps of ['{', '[]', 'null']) assert.equal(changed({ timestamps }).status, 'error');
  const first = changed({ timestamps: '{"directoryVin":" 18.12.2026 12:30:00 "}', monitorType: 'СКЛАД' });
  assert.deepEqual(Object.keys(first.items), ['directoryCarWash']);
  assert.deepEqual(first.items.directoryCarWash.data, []);
  assert.deepEqual(reads, ["'Мойка'!G2:I11"]);
  assert.deepEqual(changed({ localization: 'СКЛАД' }).items.directoryVin.data, [
    { plateNumber: '0', vin: 'false', carBrandModel: '' }, { plateNumber: 'A', vin: 'B', carBrandModel: '' }
  ]);
});

test('legacy actions and cache keep original arrays and metadata in either call order', () => {
  const rows = [['A', 'B', 'C'], ['', '', '']];
  for (const mobileFirst of [true, false]) {
    const { get, changed, cache, reads } = fixture({ VIN: rows, 'МОЙКА': [] }, { 'МОЙКА': 'СКЛАД' });
    if (mobileFirst) changed();
    const legacy = get('getDirectoryData', { directory: 'VIN' });
    assert.deepEqual(legacy.data, rows);
    const snapshot = changed();
    assert.deepEqual(snapshot.items.directoryVin, { ...legacy, timestamp: utcStamp, data: [{ plateNumber: 'A', vin: 'B', carBrandModel: 'C' }] });
    assert.deepEqual(changed(), snapshot);
    assert.deepEqual(get('getBatchData', { directories: 'VIN' }), { status: 'success', items: { VIN: legacy } });
    assert.deepEqual(get('getTimestamps', { Monitor_Type: 'СКЛАД' }).timestamps.map(t => t.directory), ['МОЙКА']);
    assert.deepEqual(JSON.parse(cache.get('DATA_V24_vin')), legacy);
    assert.deepEqual(reads, ['VIN']);
  }
  assert.equal(fixture({}).get('getDirectoryData', { directory: 'СОТРУДНИКИ' }).status, 'error');
});

test('percentages preserve precision; empty typed cells are null, not zero or false', () => {
  const rows = [
    [' TRUE ', 'истина', 'TRUE', '  text  ', '007', '0,01%', '1\u00a0234,995', '', '0.095'],
    ['НЕТ', 'false', '', null, 'Иван', '12.75%', '0', '-0,005', '100%'],
    ['', ' ', '', '', 'Мария']
  ];
  const { changed, get } = fixture({ 'МАТРИЦА НАВЫКОВ': [[], ...rows] });
  const { data } = changed().items.directorySkillsMatrix;
  assert.deepEqual(data.map(Object.values), [
    [true, true, 'TRUE', '  text  ', '007', 0.0001, 1235, null, 0.095],
    [false, false, '', '', 'Иван', 0.1275, 0, -0.01, 1],
    [null, null, '', '', 'Мария', null, null, null, null]
  ]);
  assert.deepEqual(get('getDirectoryData', { directory: 'МАТРИЦА НАВЫКОВ' }).data, [[], ...rows]);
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

test('registry time zone, explicit offsets and old timestamps work independently of the client', () => {
  for (const [raw, iso] of [
    [displayStamp, utcStamp],
    ['1.07.2026 1:15:00', '2026-06-30T22:15:00.000Z'],
    ['2026-12-18T12:30:00+02:00', utcStamp],
    ['2026-12-18T10:30:00.125Z', '2026-12-18T10:30:00.125Z']
  ]) {
    const { changed, get, reads } = fixture({ VIN: [['A']] }, {}, { stamps: { VIN: raw } });
    for (const stamp of [raw, iso, iso.replace('.000Z', 'Z')]) {
      assert.deepEqual(changed({ timestamps: JSON.stringify({ directoryVin: stamp }) }).items, {});
    }
    assert.deepEqual(reads, []);
    assert.equal(changed().items.directoryVin.timestamp, iso);
    assert.equal(get('getTimestamps').timestamps[0].timestamp, raw);
    assert.equal(get('getDirectoryData', { directory: 'VIN' }).timestamp, raw);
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
