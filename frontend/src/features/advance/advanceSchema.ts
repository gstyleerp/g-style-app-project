import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";
import { isPositiveNumber } from "../../utils/format";
import {
  createEmptyMaterial,
  isMaterialValid,
  materialSchema,
} from "../materials/materialSchema";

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
        ctx.addIssue({
          code: "custom",
          path: ["cash"],
          message: ERROR_MESSAGES.INVALID_CASH,
        });
      }
      if (!values.currency) {
        ctx.addIssue({
          code: "custom",
          path: ["currency"],
          message: ERROR_MESSAGES.CURRENCY_REQUIRED,
        });
      }
      return;
    }

    const materialsValid = values.materials.every(isMaterialValid);
    if (materialsValid && !values.materials.some((item) => item.name)) {
      ctx.addIssue({
        code: "custom",
        path: ["materials"],
        message: ERROR_MESSAGES.ADVANCE_REQUIRED,
      });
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
  if (errors.cash || errors.currency) return ERROR_MESSAGES.INVALID_MONEY_ADVANCE;
  if (errors.materials?.root) return ERROR_MESSAGES.ADVANCE_REQUIRED;
  return ERROR_MESSAGES.INVALID_MATERIALS;
}
