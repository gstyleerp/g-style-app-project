import { z } from "zod";
import type { SyncData } from "../../services/api/endpoints";
import { readDirectories } from "../../services/directoryCache";

const text = z.string().trim();
const stockRow = z.object({
  materialName: text,
  storageZone: text,
  NR: z.int().nullable(),
  price: z.number().nullable(),
  stockQty: z.number().nullable(),
});

const directories = z.object({
  directoryEmployees: z.array(z.object({ employee: text, storageZone: text })),
  directoryVin: z.array(z.object({ plateNumber: text, vin: text, carBrandModel: text })),
  directoryCarModels: z.array(z.object({ carBrandModel: text })),
  directorySkillsMatrix: z.array(
    z.object({
      Services: text,
      ServiceGroup: text,
      employee: text,
      defectEnabled: z.boolean().nullable(),
    }),
  ),
  directoryCarWash: z.array(z.object({ carWashRequiredService: text })),
  directoryMaterials: z.array(z.object({ ServiceGroup: text, materialName: text })),
  directoryStock: z.array(stockRow),
});

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

export function only(options: string[]) {
  return options.length === 1 ? options[0] : "";
}

export function isWash(serviceGroup: string) {
  return serviceGroup === "Мойка";
}

export async function loadWorkCatalog(user: SyncData["user"]) {
  const data = await readDirectories(Object.keys(directories.shape));
  return createWorkCatalog(directories.parse(data), user);
}

export function createWorkCatalog(data: z.infer<typeof directories>, user: SyncData["user"]) {
  const { directorySkillsMatrix: skills, directoryEmployees: staff } = data;
  const employee = user.employee.trim();
  const gmail = typeof user.gmail === "string" ? user.gmail.trim() : "";
  const zone = typeof user.storageZone === "string" ? user.storageZone.trim() : "";
  const employees = unique(staff.map((row) => row.employee));
  const models = unique(data.directoryCarModels.map((row) => row.carBrandModel));
  const cars = data.directoryVin.map((row) => ({
    plate: row.plateNumber,
    vin: row.vin,
    model: row.carBrandModel,
  }));

  const lots = indexStock(data.directoryStock);
  const byPlate = new Map<string, (typeof cars)[number]>();
  const byVin = new Map<string, (typeof cars)[number]>();
  for (const car of cars) {
    const plate = car.plate.toUpperCase();
    const vin = car.vin.toUpperCase();
    if (plate && !byPlate.has(plate)) byPlate.set(plate, car);
    if (vin && !byVin.has(vin)) byVin.set(vin, car);
  }

  return {
    employee,
    gmail,
    models,
    findVehicle(key: "plate" | "vin", query: string) {
      return (key === "plate" ? byPlate : byVin).get(query.trim().toUpperCase());
    },
    materialWriteOff: user.materialWriteOff === true,
    plate: unique(cars.map((row) => row.plate)),
    vin: unique(cars.map((row) => row.vin)),
    work: unique(skills.map((row) => row.Services)),
    washGroup: unique(data.directoryCarWash.map((row) => row.carWashRequiredService)),
    washEmployee: employees,
    groups(work: string) {
      return work
        ? unique(skills.filter((s) => s.Services === work).map((s) => s.ServiceGroup))
        : [];
    },
    partners(group: string) {
      if (!group) return [];
      const names = new Set(
        skills.filter((s) => s.ServiceGroup === group).map((s) => s.employee),
      );
      return employees.filter((name) => name !== employee && names.has(name));
    },
    materials(group: string, partners: string[]) {
      const candidates = group
        ? unique(
            data.directoryMaterials
              .filter((row) => row.ServiceGroup === group)
              .map((row) => row.materialName),
          )
        : [];
      const zones = new Set(
        staff
          .filter(
            (row) => partners.includes(row.employee) || (!zone && row.employee === employee),
          )
          .map((row) => row.storageZone),
      );
      if (zone) zones.add(zone);
      const available = new Map<string, Map<string, StockRow>>();
      for (const name of candidates) {
        const entries = new Map<string, StockRow>();
        for (const [label, row] of lots.get(name) ?? []) {
          if (zones.has(row.storageZone)) entries.set(label, row);
        }
        if (entries.size) available.set(name, entries);
      }
      return {
        names: [...available.keys()],
        disabled: !group,
        defectEnabled:
          !!group && skills.some((s) => s.ServiceGroup === group && s.defectEnabled),
        stock(name: string): ReadonlyMap<string, StockRow> {
          return available.get(name) ?? new Map<string, StockRow>();
        },
      };
    },
  };
}

export type StockRow = z.infer<typeof stockRow>;

// При совпадении NR в разных зонах показываем зону даже до выбора напарников:
// подпись выбранной партии не должна меняться при изменении списка доступных зон.
function indexStock(rows: StockRow[]) {
  const lots = new Map<string, Map<string, StockRow>>();
  const counts = new Map<string, number>();
  const key = (row: StockRow) => `${row.NR}:${row.materialName}`;
  const usable = rows.filter(
    (row) => row.NR !== null && row.storageZone && row.materialName && (row.stockQty ?? 0) > 0,
  );
  for (const row of usable) {
    counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  }
  for (const row of usable) {
    const label =
      counts.get(key(row)) === 1 ? String(row.NR) : `${row.NR} · ${row.storageZone}`;
    const entries = lots.get(row.materialName) ?? new Map<string, StockRow>();
    entries.set(label, row);
    lots.set(row.materialName, entries);
  }
  return lots;
}

export type WorkCatalog = ReturnType<typeof createWorkCatalog>;
export type WorkMaterials = ReturnType<WorkCatalog["materials"]>;
