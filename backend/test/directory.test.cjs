const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '../src');
const scripts = fs.readdirSync(src, { recursive: true }).filter(name => name.endsWith('.js'))
  .map(name => new vm.Script(fs.readFileSync(path.join(src, name), 'utf8'), { filename: name }));

const mobile = 'МОБИЛЬНЫЙ';
const basic = 'БАЗОВЫЕ СПРАВОЧНИКИ';
const positions = ['Должность', 'Зона хранения'];
const groups = ['Название', '№ столбца в Материалах'];
const title = 'ГРУППЫ РАБОТ и УСЛУГИ';
const washHeaders = [['МОЙКА', '', ''], ['Работы', '', 'Лимит']];

// Exercise the real GET route, registry filtering, employee selection and cache serialization.
function fixture(sources, types = {}, washRange = "'Мойка'!G2:I11", extraRanges = {}) {
  const cache = new Map();
  const reads = [];
  const ctx = vm.createContext({
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: text => ({ setMimeType: () => JSON.parse(text) })
    }
  });
  scripts.forEach(script => script.runInContext(ctx));
  ctx.DirectoryRepository_readRegistryRows = () => Object.keys(sources).map(name =>
    [name, 't1', 'book', name === 'МОЙКА' ? washRange : name, 'target', 'A4', types[name] ?? mobile]);
  ctx.DirectoryRepository_readRange = (_, range) => {
    reads.push(range);
    if (range === washRange) return sources['МОЙКА'];
    return extraRanges[range] ?? sources[range];
  };
  ctx.DirectoryRepository_getSpreadsheet = () => ({ getId: () => 'book' });
  const headers = ['Имя', 'Gmail', 'Доступ', 'Токен', 'Должность', 'Объём', 'Списание', 'Дни',
    'Статус', 'Лимиты', 'Лимит', 'Накоплено'];
  ctx.DirectoryRepository_batchGetValues = (_, ranges) => {
    if (ranges.length === 2) return [[[mobile, '{A4:L}, фильтр{I4:I;"Работает"}']], [headers]];
    reads.push('СОТРУДНИКИ');
    return [[headers, ...sources['СОТРУДНИКИ']]];
  };
  const get = (action, params = {}) => ctx.doGet({ parameter: { action, ...params } });
  return { get, reads, cache, changed: params => get('getChangedData', params) };
}

test('mobile snapshot uses all ten schemas, filters employees and never loads registries', () => {
  const columns = count => Array.from({ length: count }, (_, i) => String(i + 1));
  const employee = columns(12);
  employee[3] = 'test-token';
  employee[8] = 'Работает';
  const { changed, reads } = fixture({
    'СОТРУДНИКИ': [columns(12), employee],
    'Материалы по работам': [columns(8)],
    'МАТРИЦА НАВЫКОВ': [columns(9)],
    'МАРКА, МОДЕЛЬ': [['Марка, модель'], columns(1)],
    VIN: [columns(3)],
    'МОЙКА': [...washHeaders, ['1', '', '2']],
    [basic]: [['', '', '', title], [...positions, '', ...groups], [], ['Директор', 'Склад', '', 'Шумка', '25']],
    'ОТКРЫТЫЕ ЗАКАЗ-НАРЯДЫ': [columns(4)],
    'СКЛАДСКИЕ ОСТАТКИ': [columns(15)],
    'ЕДИНЫЙ РЕЕСТР': [], 'РЕЕСТР ДВИЖЕНИЯ МАТЕРИАЛОВ': [], 'Другой': []
  });
  const expected = {
    directoryEmployees: 'name gmail accessEnabled accessToken position showWorkVolume writeOffMaterials historyDays status bufferLimitsEnabled bufferLimit bufferAccumulated',
    directoryMaterials: 'workGroups name itemType writeOffType minStock maxStock soundproofingRetail useBuffer',
    directorySkills: 'masterWriteOff defectEnabled workGroup work employee skillPercent washerPay washMaterialsCost plannedMarginPercent',
    directoryCarModels: 'makeModel',
    directoryVin: 'plateNumber vin makeModel',
    directoryCarWash: 'works orderLimit',
    directoryPositionsStorage: 'position storageZone',
    directoryWorkGroups: 'name materialColumn',
    directoryOpenOrders: 'orderNumber plateNumber vin washWorks',
    directoryStock: 'receiptDate lastRecordId name supplier rollNumber purchasedQty purchasedCost price comment writtenOffQty writtenOffCost stockQty stockCost storageZone master'
  };
  const response = changed();
  assert.equal(response.status, 'success');
  assert.deepEqual(Object.keys(response.items).sort(), Object.keys(expected).sort());
  for (const [id, fields] of Object.entries(expected)) {
    const item = response.items[id];
    assert.equal(item.status, 'success', item.message);
    assert.equal(item.timestamp, 't1');
    assert.equal(item.data.length, 1);
    const keys = fields.split(' ');
    assert.deepEqual(Object.keys(item.data[0]), keys);
    const values = {
      directoryEmployees: employee, directoryPositionsStorage: ['Директор', 'Склад'], directoryWorkGroups: ['Шумка', '25']
    };
    assert.deepEqual(Object.values(item.data[0]), values[id] ?? columns(keys.length));
  }
  assert.equal(response.items.directoryEmployees.headers[8], 'Статус');
  assert.deepEqual(changed({ Monitor_Type: 'СКЛАД' }), response);
  assert.equal(reads.length, 9);
});

test('wash skips both header rows and reads G4:I11 without modifying the cached three columns', () => {
  const rows = [
    ...washHeaders, ['Полировка', '', '4'], ['', '', ''],
    ['Тонировка', '', 0], ...Array.from({ length: 4 }, () => ['', '', '']), ['Шумка', '', '2']
  ];
  const { get, changed, reads } = fixture({ 'МОЙКА': rows });
  const wash = changed().items.directoryCarWash;
  assert.deepEqual(wash.data, [
    { works: 'Полировка', orderLimit: '4' }, { works: 'Тонировка', orderLimit: 0 }, { works: 'Шумка', orderLimit: '2' }
  ]);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, rows);
  assert.deepEqual(changed().items.directoryCarWash, wash);
  assert.deepEqual(reads, ["'Мойка'!G2:I11"]);
});

test('wash reads only the fixed table on the registered sheet when the legacy range is wider', () => {
  const source = "'Услуги мойки'!A1:Z";
  const range = "'Услуги мойки'!G2:I11";
  const legacy = [['Другие данные']];
  const { get, changed, reads } = fixture({ 'МОЙКА': legacy }, {}, source, {
    [range]: [...washHeaders, ['Шумка', '', '5']]
  });
  assert.deepEqual(changed({ timestamps: '{"directoryCarWash":"t1"}' }).items, {});
  assert.deepEqual(reads, []);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, legacy);
  const wash = changed().items.directoryCarWash;
  assert.equal(wash.range, range);
  assert.deepEqual(wash.data, [{ works: 'Шумка', orderLimit: '5' }]);
  assert.deepEqual(get('getDirectoryData', { directory: 'МОЙКА' }).data, legacy);
  assert.deepEqual(reads, [source, range]);
});

test('side-by-side blocks with different header rows skip blank rows independently', () => {
  const { changed, get } = fixture({ [basic]: [
    [...positions, '', title], ['', '', '', ...groups], [],
    ['Директор', 'Склад', '', 'Тонировка', '9'], ['', '', '', 'Шумка', '25'], ['Бухгалтер', 'Офис']
  ] });
  const { items } = changed();
  assert.deepEqual(items.directoryPositionsStorage.data, [
    { position: 'Директор', storageZone: 'Склад' }, { position: 'Бухгалтер', storageZone: 'Офис' }
  ]);
  assert.deepEqual(items.directoryWorkGroups.data, [
    { name: 'Тонировка', materialColumn: '9' }, { name: 'Шумка', materialColumn: '25' }
  ]);
  assert.deepEqual(get('getDirectoryData', { directory: basic }).data[0], [...positions, '', title]);
});

test('stacked blocks share one timestamp and refresh together, including when one key is missing', () => {
  const { changed, reads } = fixture({ [basic]: [
    positions, [], ['Директор', 'Склад'], ['', 'Офис'], [title], ['Название', '№ столбца\nв Материалах'],
    [], ['Тонировка', '9'], ['', '']
  ] });
  const sync = timestamps => changed({ timestamps: JSON.stringify(timestamps) }).items;
  const known = { directoryPositionsStorage: 't1', directoryWorkGroups: 't1' };
  assert.deepEqual(sync(known), {});
  assert.deepEqual(reads, []);
  const items = sync({ directoryPositionsStorage: 't1' });
  assert.deepEqual(items.directoryPositionsStorage.data, [
    { position: 'Директор', storageZone: 'Склад' }, { position: '', storageZone: 'Офис' }
  ]);
  assert.deepEqual(items.directoryWorkGroups.data, [{ name: 'Тонировка', materialColumn: '9' }]);
  assert.deepEqual(sync({ ...known, directoryPositionsStorage: 'old' }), items);
  assert.deepEqual(reads, [basic]);
});

test('mobile timestamps, monitor filtering, empty cells and invalid requests', () => {
  const { changed, reads } = fixture({
    VIN: [[], ['Номер', 'VIN', 'Марка'], ['  ', ''], [0, false], ['A', 'B', null]],
    'МОЙКА': [...washHeaders, ['', '', '']], 'МАТРИЦА НАВЫКОВ': []
  }, { VIN: 'СКЛАД; мобильный', 'МОЙКА': '', 'МАТРИЦА НАВЫКОВ': 'СКЛАД' });
  for (const timestamps of ['{', '[]', 'null']) assert.equal(changed({ timestamps }).status, 'error');
  const first = changed({ timestamps: '{"directoryVin":" t1 "}', monitorType: 'СКЛАД' });
  assert.deepEqual(Object.keys(first.items), ['directoryCarWash']);
  assert.deepEqual(first.items.directoryCarWash.data, []);
  assert.deepEqual(reads, ["'Мойка'!G2:I11"]);
  assert.deepEqual(changed({ localization: 'СКЛАД' }).items.directoryVin.data, [
    { plateNumber: 0, vin: false, makeModel: '' }, { plateNumber: 'A', vin: 'B', makeModel: '' }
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
    assert.deepEqual(snapshot.items.directoryVin, { ...legacy, data: [{ plateNumber: 'A', vin: 'B', makeModel: 'C' }] });
    assert.deepEqual(changed(), snapshot);
    assert.deepEqual(get('getBatchData', { directories: 'VIN' }), { status: 'success', items: { VIN: legacy } });
    assert.deepEqual(get('getTimestamps', { Monitor_Type: 'СКЛАД' }).timestamps.map(t => t.directory), ['МОЙКА']);
    assert.deepEqual(JSON.parse(cache.get('DATA_V23_vin')), legacy);
    assert.deepEqual(reads, ['VIN']);
  }
  assert.equal(fixture({}).get('getDirectoryData', { directory: 'СОТРУДНИКИ' }).status, 'error');
});

test('missing block headers and unexpected columns do not produce a misleading timestamp', () => {
  const { changed } = fixture({ [basic]: [positions, ['Директор', 'Склад']], VIN: [['a', 'b', 'c', 'extra']] });
  const { items } = changed();
  for (const id of ['directoryPositionsStorage', 'directoryWorkGroups', 'directoryVin']) {
    assert.equal(items[id].status, 'error');
    assert.equal(items[id].timestamp, undefined);
  }
});
