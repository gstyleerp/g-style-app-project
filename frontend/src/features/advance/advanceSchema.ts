import { advanceFields, currencyRequired, validChoice } from "../../config/fields";
import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";
import { isPositiveNumber } from "../../utils/format";
import {
  createEmptyMaterial,
  isMaterialEmpty,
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

    if ((cash || advanceFields.cash.required) && !isPositiveNumber(cash)) {
      ctx.addIssue({ code: "custom", path: ["cash"], message: ERROR_MESSAGES.INVALID_CASH });
    }
    if (
      !validChoice(values.currency, {
        ...advanceFields.currency,
        required: currencyRequired(cash),
      })
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["currency"],
        message: ERROR_MESSAGES.CURRENCY_REQUIRED,
      });
    }
    if (advanceFields.comment.required && !values.comment.trim()) {
      ctx.addIssue({ code: "custom", path: ["comment"], message: ERROR_MESSAGES.REQUIRED });
    }
    if (
      (!cash || advanceFields.materials.required) &&
      values.materials.every(isMaterialEmpty)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["materials"],
        message: advanceFields.materials.required
          ? ERROR_MESSAGES.MATERIAL_REQUIRED
          : ERROR_MESSAGES.ADVANCE_REQUIRED,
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
  if (errors.comment) return ERROR_MESSAGES.REQUIRED;
  if (errors.materials?.root?.message) return errors.materials.root.message;
  return ERROR_MESSAGES.INVALID_MATERIALS;
}
