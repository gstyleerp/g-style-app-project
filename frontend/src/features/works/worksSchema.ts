import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { isPositiveNumber } from "../../utils/format";
import { createEmptyMaterial, materialSchema } from "../materials/materialSchema";

export const worksMessages = {
  vehicle: "Укажите автомобиль",
  model: "Выберите марку и модель",
  work: "Выберите работу",
  price: "Укажите стоимость",
} as const;

export const worksToasts = {
  vehicle: "Укажите автомобиль",
  main: "Укажите марку, работу и стоимость",
  materials: "Проверьте заполнение материалов",
} as const;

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
      ctx.addIssue({ code: "custom", path: ["plate"], message: worksMessages.vehicle });
    }
    if (!values.model) {
      ctx.addIssue({ code: "custom", path: ["model"], message: worksMessages.model });
    }
    if (!values.work) {
      ctx.addIssue({ code: "custom", path: ["work"], message: worksMessages.work });
    }
    if (!isPositiveNumber(values.workPrice)) {
      ctx.addIssue({ code: "custom", path: ["workPrice"], message: worksMessages.price });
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
  if (errors.plate) return worksToasts.vehicle;
  if (errors.model || errors.work || errors.workPrice) return worksToasts.main;
  return worksToasts.materials;
}
