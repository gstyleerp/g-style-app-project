import { catalog } from "../../mocks/referenceData";
import type { CatalogMaterial } from "../../types/domain";
import { isPositiveNumber, parseNumber } from "../../utils/format";
import type { MaterialDraft } from "./materialSchema";

export const findCatalogMaterial = (name: string): CatalogMaterial | undefined =>
  catalog.find((material) => material.name === name);

export const lineTotal = (item: Pick<MaterialDraft, "name" | "qty">): number | null => {
  const material = findCatalogMaterial(item.name);
  return material && isPositiveNumber(item.qty)
    ? material.price * parseNumber(item.qty)
    : null;
};

// Итог только по материалам; денежный аванс сюда не включается.
export function materialsTotal(items: MaterialDraft[]): number | null {
  let sum = 0;
  let hasValue = false;
  for (const item of items) {
    const total = lineTotal(item);
    if (total !== null) {
      sum += total;
      hasValue = true;
    }
  }
  return hasValue ? sum : null;
}

export function summarizeMaterials(items: MaterialDraft[]) {
  const used = items.filter((item) => item.name);
  return {
    materialCount: used.length,
    kosyakAmount: used
      .filter((item) => item.kosyak)
      .reduce(
        (sum, item) =>
          sum + (findCatalogMaterial(item.name)?.price ?? 0) * parseNumber(item.qty),
        0,
      ),
  };
}
