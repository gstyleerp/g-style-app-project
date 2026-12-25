import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ERROR_MESSAGES } from "../../config/errors";
import { materialFields, validChoice, workFields } from "../../config/fields";
import { washWorks } from "../../mocks/referenceData";
import { isPositiveNumber } from "../../utils/format";
import {
  createEmptyMaterial,
  isMaterialEmpty,
  materialSchema,
} from "../materials/materialSchema";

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
    if (workFields.vehicle.required && !values.plate.trim() && !values.vin.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["plate"],
        message: ERROR_MESSAGES.VEHICLE_REQUIRED,
      });
    }
    for (const key of ["plate", "vin"] as const) {
      if (!validChoice(values[key], workFields[key])) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: ERROR_MESSAGES.VEHICLE_REQUIRED,
        });
      }
    }
    if (!validChoice(values.model, workFields.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: ERROR_MESSAGES.MODEL_REQUIRED,
      });
    }
    if (!validChoice(values.work, workFields.work)) {
      ctx.addIssue({
        code: "custom",
        path: ["work"],
        message: ERROR_MESSAGES.WORK_REQUIRED,
      });
    }
    if (washWorks.includes(values.work)) {
      if (values.washEmployee && values.washGroup) {
        ctx.addIssue({
          code: "custom",
          path: ["washEmployee"],
          message: "Выберите группу или сотрудника",
        });
      } else if (
        !values.washEmployee &&
        !validChoice(values.washGroup, workFields.washGroup)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["washGroup"],
          message: ERROR_MESSAGES.SELECT_OPTION,
        });
      }
      if (!values.washGroup && !validChoice(values.washEmployee, workFields.washEmployee)) {
        ctx.addIssue({
          code: "custom",
          path: ["washEmployee"],
          message: ERROR_MESSAGES.SELECT_OPTION,
        });
      }
    }
    if (workFields.workComment.required && !values.workComment.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["workComment"],
        message: ERROR_MESSAGES.REQUIRED,
      });
    }
    if (
      (workFields.partners.required && !values.partners.length) ||
      values.partners.some((name) => !workFields.partners.options.includes(name))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["partners"],
        message: ERROR_MESSAGES.SELECT_OPTION,
      });
    }
    if (workFields.materials.required && values.materials.every(isMaterialEmpty)) {
      ctx.addIssue({
        code: "custom",
        path: ["materials"],
        message: ERROR_MESSAGES.MATERIAL_REQUIRED,
      });
    }
    if (materialFields.kosyak.required) {
      values.materials.forEach((item, index) => {
        if (!isMaterialEmpty(item) && !item.kosyak) {
          ctx.addIssue({
            code: "custom",
            path: ["materials", index, "kosyak"],
            message: ERROR_MESSAGES.REQUIRED,
          });
        }
      });
    }
    if (
      (workFields.workPrice.required || values.workPrice.trim()) &&
      !isPositiveNumber(values.workPrice)
    ) {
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
  if (errors.plate || errors.vin) return ERROR_MESSAGES.VEHICLE_REQUIRED;
  if (errors.model || errors.work || errors.workPrice)
    return ERROR_MESSAGES.INVALID_WORK_DETAILS;
  if (errors.washGroup || errors.washEmployee || errors.partners)
    return ERROR_MESSAGES.SELECT_OPTION;
  if (errors.workComment) return ERROR_MESSAGES.REQUIRED;
  return ERROR_MESSAGES.INVALID_MATERIALS;
}
