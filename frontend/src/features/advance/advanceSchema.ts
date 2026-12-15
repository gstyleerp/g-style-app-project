import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { isPositiveNumber } from "../../utils/format";
import {
  createEmptyMaterial,
  isMaterialValid,
  materialSchema,
} from "../materials/materialSchema";

export const advanceMessages = {
  cash: "Укажите корректную сумму",
  currency: "Выберите валюту",
  empty: "Укажите денежный или материальный аванс",
} as const;

export const advanceToasts = {
  money: "Укажите сумму и валюту",
  materials: "Проверьте заполнение материалов",
  empty: advanceMessages.empty,
} as const;

export const advanceSchema = z
  .object({
    cash: z.string(),
    currency: z.string(),
    comment: z.string(),
    materials: z.array(materialSchema),
  })
  .superRefine((values, ctx) => {
    const cash = values.cash.trim();

    if (cash) {
      if (!isPositiveNumber(cash)) {
        ctx.addIssue({ code: "custom", path: ["cash"], message: advanceMessages.cash });
      }
      if (!values.currency) {
        ctx.addIssue({ code: "custom", path: ["currency"], message: advanceMessages.currency });
      }
      return;
    }

    const materialsValid = values.materials.every(isMaterialValid);
    if (materialsValid && !values.materials.some((item) => item.name)) {
      ctx.addIssue({ code: "custom", path: ["materials"], message: advanceMessages.empty });
    }
  });

export type AdvanceFormValues = z.infer<typeof advanceSchema>;

export const createAdvanceDefaults = (): AdvanceFormValues => ({
  cash: "",
  currency: "",
  comment: "",
  materials: [createEmptyMaterial()],
});

// Тост показывает только первую группу ошибок — как в прототипе.
export function getAdvanceToast(errors: FieldErrors<AdvanceFormValues>): string {
  if (errors.cash || errors.currency) return advanceToasts.money;
  if (errors.materials?.root) return advanceToasts.empty;
  return advanceToasts.materials;
}
