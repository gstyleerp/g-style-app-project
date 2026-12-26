import { ERROR_MESSAGES } from "../../config/errors";
import { createEmptyMaterial, type MaterialDraft } from "../materials/materialSchema";
import { only, type StockRow, type WorkMaterials } from "./workCatalog";

export const MAX_MATERIALS = 10;

const decimal = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 2,
});

export function rounded(value: string) {
  const input = value.trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) return NaN;
  return Number(decimal.format(Number(input)));
}

export function roundInput(input: string) {
  const value = rounded(input);
  return Number.isFinite(value) ? String(value) : input;
}

export function newWorkMaterial(options: WorkMaterials, name = only(options.names)) {
  return { ...createEmptyMaterial(), name, nr: only([...options.stock(name).keys()]) };
}

export function updateStock(item: MaterialDraft, options: WorkMaterials) {
  if (!options.names.includes(item.name)) {
    return { ...newWorkMaterial(options), kosyak: item.kosyak };
  }
  const stock = options.stock(item.name);
  if (stock.has(item.nr)) return item;
  return { ...item, nr: only([...stock.keys()]), qty: "" };
}

export function materialErrors(items: MaterialDraft[], options: WorkMaterials) {
  // Несколько строк могут списывать одну партию. Сравниваем в сотых долях.
  const totals = new Map<StockRow, number>();
  for (const item of items) {
    const row = options.stock(item.name).get(item.nr);
    const qty = rounded(item.qty);
    if (row && qty > 0) totals.set(row, (totals.get(row) ?? 0) + Math.round(qty * 100));
  }
  return items.map((item) => {
    const errors: Partial<Record<keyof MaterialDraft, string>> = {};
    const row = options.stock(item.name).get(item.nr);
    if (!options.names.includes(item.name)) errors.name = ERROR_MESSAGES.MATERIAL_REQUIRED;
    if (!row) errors.nr = ERROR_MESSAGES.NR_REQUIRED;
    if (!(rounded(item.qty) > 0)) errors.qty = ERROR_MESSAGES.INVALID_QUANTITY;
    else if (row && (totals.get(row) ?? 0) > Math.round((row.stockQty ?? 0) * 100)) {
      errors.qty = `Недостаточно на складе. Остаток: ${row.stockQty ?? 0}`;
    }
    return errors;
  });
}
