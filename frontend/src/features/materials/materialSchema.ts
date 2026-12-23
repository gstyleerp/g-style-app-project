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
    if (!item.name) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: ERROR_MESSAGES.MATERIAL_REQUIRED,
      });
    }
    if (!isPositiveNumber(item.qty)) {
      ctx.addIssue({
        code: "custom",
        path: ["qty"],
        message: ERROR_MESSAGES.INVALID_QUANTITY,
      });
    }
    if (!item.nr) {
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

export function isMaterialValid(item: MaterialDraft): boolean {
  return (
    isMaterialEmpty(item) ||
    (!!item.name && isPositiveNumber(item.qty) && !!item.nr)
  );
}
