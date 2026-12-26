import type { WorkCatalog } from "./workCatalog";

function key(catalog: WorkCatalog, group: string) {
  return "g-style.partners:" + JSON.stringify([catalog.gmail, catalog.employee, group]);
}

export function readPartners(catalog: WorkCatalog, group: string) {
  try {
    const cached: unknown = JSON.parse(localStorage.getItem(key(catalog, group)) ?? "[]");
    if (Array.isArray(cached)) {
      return catalog.partners(group).filter((name) => cached.includes(name));
    }
  } catch {
    // Недоступный или повреждённый кеш не блокирует ручной выбор.
  }
  return [];
}

export function savePartners(catalog: WorkCatalog, group: string, names: string[]) {
  localStorage.setItem(key(catalog, group), JSON.stringify(names));
}
