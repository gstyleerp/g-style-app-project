import { createId } from "../../utils/id";
import { isWash, type WorkCatalog } from "./workCatalog";
import { rounded } from "./workMaterials";
import type { WorksFormValues } from "./worksSchema";

// Цена и количество имеют по два десятичных знака. Округляем произведение до копеек.
function materialCost(price: number | null, qty: number) {
  if (price === null) return null;
  const product = Math.round(price * 100) * Math.round(qty * 100);
  return Math.round(product / 100) / 100;
}

export function workRecord(values: WorksFormValues, catalog: WorkCatalog, now: Date) {
  const options = catalog.materials(values.serviceGroup, values.partners);
  const wash = isWash(values.serviceGroup);
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return {
    recordID: createId(),
    module: "РАБОТЫ",
    operationDate: localDate.toISOString().slice(0, 10),
    carBrandModel: values.model,
    plateNumber: values.plate || null,
    vin: values.vin || null,
    Services: values.work,
    ServiceGroup: values.serviceGroup,
    orderWorkCost: values.workPrice ? rounded(values.workPrice) : null,
    comment: values.workComment.trim() || null,
    carWashRequiredService: (wash && values.washGroup) || null,
    counterpartyName: (wash && values.washEmployee) || null,
    Master: [catalog.employee, ...values.partners],
    materials: catalog.materialWriteOff
      ? values.materials.map((item) => {
          // Проверено по той же строке склада в worksSchema.
          const row = options.stock(item.name).get(item.nr)!;
          const materialQty = rounded(item.qty);
          return {
            defectAtMasterExpense: options.defectEnabled && item.kosyak,
            materialName: item.name,
            NR: row.NR,
            materialQty,
            materialPrice: row.price,
            materialCost: materialCost(row.price, materialQty),
            storageZone: row.storageZone,
          };
        })
      : [],
    registrarName: catalog.employee,
    registrarGmail: catalog.gmail || null,
    registrationDate: now.toISOString(),
  };
}
