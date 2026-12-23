import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";
import { isPositiveNumber } from "../../utils/format";
import { createEmptyMaterial, materialSchema } from "../materials/materialSchema";

export const worksSchema = z
  .object({
    plate: z.string(),
    vin: z.string(),
    model: z.string(),
    work: z.string(),
    washGroup: z.string(),
    washEmployee: z.string(),
    workPrice: z.string(),
    workComment: z.string(),
    partners: z.array(z.string()),
    materials: z.array(materialSchema),
  })
  .superRefine((values, ctx) => {
    if (!values.plate.trim() && !values.vin.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["plate"],
        message: ERROR_MESSAGES.VEHICLE_REQUIRED,
      });
    }
    if (!values.model) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: ERROR_MESSAGES.MODEL_REQUIRED,
      });
    }
    if (!values.work) {
      ctx.addIssue({
        code: "custom",
        path: ["work"],
        message: ERROR_MESSAGES.WORK_REQUIRED,
      });
    }
    if (!isPositiveNumber(values.workPrice)) {
      ctx.addIssue({
        code: "custom",
        path: ["workPrice"],
        message: ERROR_MESSAGES.INVALID_WORK_PRICE,
      });
    }
  });

export type WorksFormValues = z.infer<typeof worksSchema>;

export const createWorksDefaults = (partners: string[]): WorksFormValues => ({
  plate: "",
  vin: "",
  model: "",
  work: "",
  washGroup: "",
  washEmployee: "",
  workPrice: "",
  workComment: "",
  partners,
  materials: [createEmptyMaterial()],
});

// Тост показывает только первую группу ошибок — как в прототипе.
export function getWorksToast(errors: FieldErrors<WorksFormValues>): string {
  if (errors.plate) return ERROR_MESSAGES.VEHICLE_REQUIRED;
  if (errors.model || errors.work || errors.workPrice) return ERROR_MESSAGES.INVALID_WORK_DETAILS;
  return ERROR_MESSAGES.INVALID_MATERIALS;
}
