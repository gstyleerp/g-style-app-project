import { materialFields, validChoice } from "../../config/fields";
import { findCatalogMaterial } from "./materialUtils";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";
import { isPositiveNumber } from "../../utils/format";

export const materialSchema = z
  .object({
    name: z.string(),
    nr: z.string(),
    qty: z.string(),
    kosyak: z.boolean(),
  })
  .superRefine((item, ctx) => {
    if (isMaterialEmpty(item)) return;
    if (!validChoice(item.name, materialFields.name)) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: ERROR_MESSAGES.MATERIAL_REQUIRED,
      });
    }
    if ((materialFields.qty.required || item.qty.trim()) && !isPositiveNumber(item.qty)) {
      ctx.addIssue({
        code: "custom",
        path: ["qty"],
        message: ERROR_MESSAGES.INVALID_QUANTITY,
      });
    }
    const options = findCatalogMaterial(item.name)?.nrs ?? [];
    if (!validChoice(item.nr, { ...materialFields.nr, options })) {
      ctx.addIssue({
        code: "custom",
        path: ["nr"],
        message: ERROR_MESSAGES.NR_REQUIRED,
      });
    }
  });

export type MaterialDraft = z.infer<typeof materialSchema>;

export interface MaterialsFormValues {
  materials: MaterialDraft[];
}

export const createEmptyMaterial = (): MaterialDraft => ({
  name: "",
  nr: "",
  qty: "",
  kosyak: false,
});

export function isMaterialEmpty(item: MaterialDraft): boolean {
  return !item.name && !item.qty && !item.nr && !item.kosyak;
}
