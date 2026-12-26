import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ERROR_MESSAGES as messages } from "../../config/errors";
import { validChoice, workFields } from "../../config/fields";
import { createEmptyMaterial, materialFieldsSchema } from "../materials/materialSchema";
import { isWash, type WorkCatalog } from "./workCatalog";
import { materialErrors, MAX_MATERIALS, rounded } from "./workMaterials";

const fields = z.object({
  plate: z.string().trim(),
  vin: z.string().trim(),
  model: z.string(),
  work: z.string(),
  serviceGroup: z.string(),
  washGroup: z.string(),
  washEmployee: z.string(),
  workPrice: z.string().trim(),
  workComment: z.string().max(500, messages.COMMENT_LIMIT),
  partners: z.array(z.string()),
  regularPartners: z.boolean(),
  materials: z.array(materialFieldsSchema),
});

export type WorksFormValues = z.infer<typeof fields>;

export function worksSchema(catalog: WorkCatalog) {
  return fields.superRefine((values, ctx) => {
    function error(name: keyof WorksFormValues, message: string) {
      ctx.addIssue({ code: "custom", path: [name], message });
    }
    if (workFields.vehicle.required && !values.plate && !values.vin)
      error("plate", messages.VEHICLE_REQUIRED);
    if (values.vin && !/^[A-Za-z0-9]{6}$/.test(values.vin)) error("vin", messages.INVALID_VIN);
    if (!validChoice(values.model, { ...workFields.model, options: catalog.models }))
      error("model", messages.MODEL_REQUIRED);
    if (!validChoice(values.work, { ...workFields.work, options: catalog.work }))
      error("work", messages.WORK_REQUIRED);
    if (
      !validChoice(values.serviceGroup, {
        ...workFields.serviceGroup,
        options: catalog.groups(values.work),
      })
    ) {
      error("serviceGroup", messages.GROUP_REQUIRED);
    }
    if (isWash(values.serviceGroup)) {
      const service = catalog.washGroup.includes(values.washGroup);
      const employee = catalog.washEmployee.includes(values.washEmployee);
      if (!(service && !values.washEmployee) && !(employee && !values.washGroup)) {
        error("washGroup", messages.WASH_REQUIRED);
        error("washEmployee", messages.WASH_REQUIRED);
      }
    }
    if (
      (workFields.workPrice.required || values.workPrice) &&
      !Number.isFinite(rounded(values.workPrice))
    ) {
      error("workPrice", messages.INVALID_WORK_PRICE);
    }
    if (workFields.workComment.required && !values.workComment.trim())
      error("workComment", messages.REQUIRED);
    const allowed = catalog.partners(values.serviceGroup);
    if (
      (workFields.partners.required && !values.partners.length) ||
      values.partners.some((name) => !allowed.includes(name))
    ) {
      error("partners", messages.SELECT_OPTION);
    }
    if (!catalog.materialWriteOff) return;
    if (
      (workFields.materials.required && !values.materials.length) ||
      values.materials.length > MAX_MATERIALS
    ) {
      error("materials", messages.INVALID_MATERIALS);
    }
    const options = catalog.materials(values.serviceGroup, values.partners);
    materialErrors(values.materials, options).forEach((errors, i) => {
      for (const [key, message] of Object.entries(errors)) {
        ctx.addIssue({ code: "custom", path: ["materials", i, key], message });
      }
    });
  });
}

export const createWorksDefaults = (catalog: WorkCatalog): WorksFormValues => ({
  plate: "",
  vin: "",
  model: "",
  work: "",
  serviceGroup: "",
  washGroup: "",
  washEmployee: "",
  workPrice: "",
  workComment: "",
  partners: [],
  regularPartners: false,
  materials: catalog.materialWriteOff ? [createEmptyMaterial()] : [],
});

export function getWorksToast(errors: FieldErrors<WorksFormValues>): string {
  return (
    errors.plate?.message ??
    errors.vin?.message ??
    errors.model?.message ??
    errors.work?.message ??
    errors.serviceGroup?.message ??
    errors.washGroup?.message ??
    errors.washEmployee?.message ??
    errors.workPrice?.message ??
    errors.workComment?.message ??
    errors.partners?.message ??
    messages.INVALID_MATERIALS
  );
}
