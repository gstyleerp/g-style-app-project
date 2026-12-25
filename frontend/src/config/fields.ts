import type { AdvanceFormValues } from "../features/advance/advanceSchema";
import type { AuthFormValues } from "../features/auth/authSchema";
import type { MaterialDraft } from "../features/materials/materialSchema";
import type { WorksFormValues } from "../features/works/worksSchema";
import {
  cars,
  catalog,
  currencies,
  employees,
  models,
  washGroups,
  works,
} from "../mocks/referenceData";

interface FieldSettings {
  required: boolean;
}

interface ListSettings extends FieldSettings {
  clearable: boolean;
  options: readonly string[];
}

export interface ChoiceSettings extends ListSettings {
  allowCustomValue: boolean;
}

type Fields<T, Choices extends keyof T = never> = {
  [K in keyof T]: K extends Choices ? ChoiceSettings : FieldSettings;
};

export const authFields: Fields<AuthFormValues> = {
  accessToken: { required: true },
};

type WorkChoices = "plate" | "vin" | "model" | "work" | "washGroup" | "washEmployee";

export const workFields: Fields<WorksFormValues, WorkChoices> & {
  vehicle: FieldSettings;
  partners: ListSettings & { multiple: true };
} = {
  // Требование к паре: достаточно любого одного идентификатора.
  vehicle: { required: true },
  plate: {
    required: false,
    clearable: true,
    allowCustomValue: true,
    options: cars.map((car) => car.plate),
  },
  vin: {
    required: false,
    clearable: true,
    allowCustomValue: true,
    options: cars.map((car) => car.vin),
  },
  model: { required: true, clearable: true, allowCustomValue: false, options: models },
  work: { required: true, clearable: true, allowCustomValue: false, options: works },
  washGroup: {
    required: false,
    clearable: true,
    allowCustomValue: false,
    options: washGroups,
  },
  washEmployee: {
    required: false,
    clearable: true,
    allowCustomValue: false,
    options: employees,
  },
  workPrice: { required: true },
  workComment: { required: false },
  partners: { required: false, clearable: true, multiple: true, options: employees },
  materials: { required: false },
};

export const advanceFields: Fields<AdvanceFormValues, "currency"> = {
  cash: { required: false },
  // Валюта обязательна только при денежном авансе.
  currency: { required: true, clearable: true, allowCustomValue: false, options: currencies },
  comment: { required: false },
  materials: { required: false },
};

export function currencyRequired(cash: string) {
  return advanceFields.currency.required && !!cash.trim();
}

// Настройки применяются к непустым строкам. NR зависит от материала.
export const materialFields: Fields<Omit<MaterialDraft, "nr">, "name"> & {
  nr: Omit<ChoiceSettings, "options">;
} = {
  name: {
    required: true,
    clearable: true,
    allowCustomValue: false,
    options: catalog.map((item) => item.name),
  },
  nr: { required: true, clearable: true, allowCustomValue: false },
  qty: { required: true },
  kosyak: { required: false },
};

export function validChoice(value: string, settings: ChoiceSettings) {
  return value.trim()
    ? settings.allowCustomValue || settings.options.includes(value)
    : !settings.required;
}
