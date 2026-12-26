import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

// Используем тот же загрузчик TS, что и в приложении, без HTTP-сервера и браузера.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = (name) => vite.ssrLoadModule(`/src/features/works/${name}.ts`);
const { createWorkCatalog } = await load("workCatalog");
const { worksSchema, createWorksDefaults } = await load("worksSchema");
const { newWorkMaterial, updateStock } = await load("workMaterials");
const { workRecord } = await load("workRecord");
const { acceptsDecimalEdit } = await vite.ssrLoadModule("/src/components/ui/decimalInput.ts");

test("decimal edits allow one separator and respect selected text", () => {
  assert.ok(acceptsDecimalEdit("", 0, 0, "12,345"));
  assert.ok(acceptsDecimalEdit("12,3", 2, 3, "."));
  assert.ok(acceptsDecimalEdit("12,3", 0, 4, ""));
  for (const text of ["а", "e", "-2", "1 000", "+", "1.2", ",", "."]) {
    assert.equal(acceptsDecimalEdit("12,3", 4, 4, text), false);
  }
});

const user = {
  employee: "А",
  gmail: "a@example.org",
  storageZone: "1",
  materialWriteOff: true,
};
const sources = {
  directoryEmployees: [
    user,
    { employee: "Б", storageZone: "2" },
    { employee: "В", storageZone: "3" },
  ],
  directoryVin: ["ABC123", "XYZ789"].map((vin) => ({
    plateNumber: "007",
    vin,
    carBrandModel: "BMW",
  })),
  directoryCarModels: [{ carBrandModel: "BMW" }],
  directorySkillsMatrix: [
    { Services: "Полировка", ServiceGroup: "Кузов", employee: "А", defectEnabled: true },
    { Services: "Полировка", ServiceGroup: "Кузов", employee: "Б", defectEnabled: true },
    { Services: "Мойка", ServiceGroup: "Уход", employee: "В", defectEnabled: false },
    { Services: "Очистка", ServiceGroup: "Мойка", employee: "В", defectEnabled: false },
  ],
  directoryCarWash: [{ carWashRequiredService: "Полировка" }],
  directoryMaterials: [{ ServiceGroup: "Кузов", materialName: "Паста" }],
  directoryStock: ["1", "2", "3"].map((storageZone, i) => ({
    materialName: "Паста",
    storageZone,
    NR: i + 1,
    price: 10.33,
    stockQty: 2,
  })),
};
const catalog = createWorkCatalog(sources, user);
const schema = worksSchema(catalog);
const options = catalog.materials("Кузов", []);
const item = { ...newWorkMaterial(options), qty: "1" };
const valid = {
  ...createWorksDefaults(catalog),
  plate: "007",
  model: "BMW",
  work: "Полировка",
  serviceGroup: "Кузов",
  materials: [item],
};

test("vehicle lookup preserves first match, custom identifiers require at least one valid value", () => {
  assert.equal(catalog.findVehicle("plate", "007").vin, "ABC123");
  assert.equal(catalog.findVehicle("vin", "xyz789").plate, "007");
  assert.ok(schema.safeParse({ ...valid, plate: "", vin: "a1b2c3" }).success);
  for (const patch of [
    { plate: "" },
    { vin: "123" },
    { vin: "АБВ123" },
    { model: "VW" },
    { workComment: "1".repeat(501) },
    { workPrice: "NaN" },
  ]) {
    assert.equal(schema.safeParse({ ...valid, ...patch }).success, false);
  }
});

test("groups, partners and lots use matching directories and eligible zones", () => {
  assert.deepEqual(catalog.groups("Полировка"), ["Кузов"]);
  assert.deepEqual(catalog.partners("Кузов"), ["Б"]);
  assert.deepEqual(item, { name: "Паста", nr: "1", qty: "1", kosyak: false });
  assert.deepEqual([...catalog.materials("Кузов", ["Б"]).stock("Паста").keys()], ["1", "2"]);
  assert.deepEqual(updateStock({ ...item, nr: "2" }, options), { ...item, qty: "" });
  for (const patch of [
    { serviceGroup: "Уход" },
    { partners: ["А"] },
    { partners: ["В"] },
    { materials: [{ ...item, nr: "2" }] },
  ]) {
    assert.equal(schema.safeParse({ ...valid, ...patch }).success, false);
  }
});

test("only materials with a positive, numbered lot in an eligible zone are offered", () => {
  const lot = sources.directoryStock[0];
  const filtered = createWorkCatalog(
    {
      ...sources,
      directoryMaterials: [
        ...sources.directoryMaterials,
        { ServiceGroup: "Кузов", materialName: "Лента" },
        { ServiceGroup: "Уход", materialName: "Мыло" },
      ],
      directoryStock: [
        lot,
        { ...lot, NR: 2, stockQty: 0 },
        { ...lot, NR: 3, stockQty: -1 },
        { ...lot, NR: 4, stockQty: null },
        { ...lot, materialName: "Лента", NR: null },
        { ...lot, materialName: "Лента", NR: 5, stockQty: 0 },
        { ...lot, materialName: "Лента", NR: 6, storageZone: "2" },
        { ...lot, materialName: "Мыло" },
      ],
    },
    user,
  );
  const solo = filtered.materials("Кузов", []);
  const team = filtered.materials("Кузов", ["Б"]);
  assert.deepEqual(solo.names, ["Паста"]);
  assert.deepEqual([...solo.stock("Паста").keys()], ["1"]);
  assert.deepEqual(team.names, ["Паста", "Лента"]);
  assert.deepEqual([...team.stock("Лента").keys()], ["6"]);
  assert.equal(updateStock(item, team), item);
  const tape = { ...item, name: "Лента", nr: "6" };
  assert.deepEqual(updateStock(tape, solo), { ...item, qty: "" });
  assert.equal(
    worksSchema(filtered).safeParse({ ...valid, materials: [tape] }).success,
    false,
  );
});

test("partner changes clear unavailable rows and auto-select the only newly available lot", () => {
  const shared = createWorkCatalog(
    { ...sources, directoryStock: [sources.directoryStock[1]] },
    user,
  );
  const solo = shared.materials("Кузов", []);
  const team = shared.materials("Кузов", ["Б"]);
  const empty = { name: "", nr: "", qty: "", kosyak: false };
  assert.deepEqual(solo.names, []);
  assert.deepEqual(updateStock({ ...item, nr: "2" }, solo), empty);
  assert.deepEqual(updateStock(empty, team), { ...item, nr: "2", qty: "" });
  assert.equal(worksSchema(shared).safeParse({ ...valid, materials: [empty] }).success, false);
});

test("materials are mandatory, limited to ten and share the same stock balance", () => {
  const small = { ...item, qty: "0,2" };
  assert.ok(schema.safeParse({ ...valid, materials: Array(10).fill(small) }).success);
  for (const materials of [
    [],
    [item, { ...item, qty: "" }],
    [item, { ...item, qty: "1.005" }],
    [{ ...item, qty: "0" }],
    Array(11).fill({ ...item, qty: "0.1" }),
  ]) {
    assert.equal(schema.safeParse({ ...valid, materials }).success, false);
  }
});

test("registry payload retains numeric NR, rounded cost and actual storage zone", () => {
  const values = schema.parse({
    ...valid,
    partners: ["Б"],
    workPrice: "100,125",
    materials: [{ ...item, nr: "2", qty: "1.204", kosyak: true }],
  });
  const result = workRecord(values, catalog, new Date());
  assert.deepEqual(result.Master, ["А", "Б"]);
  assert.equal(result.orderWorkCost, 100.13);
  assert.equal(result.registrarGmail, user.gmail);
  assert.deepEqual(result.materials, [
    {
      materialName: "Паста",
      NR: 2,
      storageZone: "2",
      materialPrice: 10.33,
      materialQty: 1.2,
      materialCost: 12.4,
      defectAtMasterExpense: true,
    },
  ]);
});

test("wash requires exactly one choice, including self, without mandatory write-off", () => {
  const noStock = createWorkCatalog(sources, { ...user, materialWriteOff: false });
  const wash = { ...valid, work: "Очистка", serviceGroup: "Мойка", materials: [] };
  const check = worksSchema(noStock);
  const ordinary = { ...wash, work: "Мойка", serviceGroup: "Уход" };
  assert.ok(check.safeParse(ordinary).success);
  const stale = workRecord({ ...ordinary, washEmployee: "А" }, noStock, new Date());
  assert.equal(stale.counterpartyName, null);
  assert.equal(stale.carWashRequiredService, null);
  assert.equal(check.safeParse(wash).success, false);
  assert.equal(
    check.safeParse({ ...wash, washGroup: "Полировка", washEmployee: "А" }).success,
    false,
  );
  const result = workRecord(check.parse({ ...wash, washEmployee: "А" }), noStock, new Date());
  assert.equal(result.counterpartyName, "А");
  assert.equal(result.carWashRequiredService, null);
  assert.equal(result.orderWorkCost, null);
  assert.deepEqual(result.materials, []);
});

test("matching NR in two zones uses the chosen lot and its own price", () => {
  const other = { ...sources.directoryStock[0], storageZone: "2", price: 99 };
  const shared = createWorkCatalog(
    { ...sources, directoryStock: [sources.directoryStock[0], other] },
    user,
  );
  const own = newWorkMaterial(shared.materials("Кузов", []));
  const lots = shared.materials("Кузов", ["Б"]).stock("Паста");
  assert.equal(lots.size, 2);
  assert.equal(lots.get(own.nr).storageZone, "1");
  const nr = [...lots.keys()].find((key) => key !== own.nr);
  const values = worksSchema(shared).parse({
    ...valid,
    partners: ["Б"],
    materials: [{ ...item, nr }],
  });
  const result = workRecord(values, shared, new Date());
  assert.equal(result.materials[0].materialPrice, 99);
  assert.equal(result.materials[0].NR, 1);
  assert.equal(result.materials[0].storageZone, "2");
});
