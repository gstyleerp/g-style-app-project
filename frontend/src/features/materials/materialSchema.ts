import { z } from "zod";
import { isPositiveNumber } from "../../utils/format";

export const materialMessages = {
  name: "Выберите материал",
  qty: "Укажите количество",
  nr: "Выберите NR",
} as const;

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
      ctx.addIssue({ code: "custom", path: ["name"], message: materialMessages.name });
    }
    if (!isPositiveNumber(item.qty)) {
      ctx.addIssue({ code: "custom", path: ["qty"], message: materialMessages.qty });
    }
    if (!item.nr) {
      ctx.addIssue({ code: "custom", path: ["nr"], message: materialMessages.nr });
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
