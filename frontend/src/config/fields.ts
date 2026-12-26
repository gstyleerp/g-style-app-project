import type { AdvanceFormValues } from "../features/advance/advanceSchema";
import type { AuthFormValues } from "../features/auth/authSchema";
import type { MaterialDraft } from "../features/materials/materialSchema";
import type { WorksFormValues } from "../features/works/worksSchema";
import { catalog, currencies } from "../mocks/referenceData";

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

const requiredChoice = { required: true, clearable: true, allowCustomValue: false };
const vehicleId = { required: false, clearable: true, allowCustomValue: true };

export const workFields = {
  vehicle: { required: true },
  plate: vehicleId,
  vin: vehicleId,
  model: requiredChoice,
  work: requiredChoice,
  serviceGroup: requiredChoice,
  washGroup: requiredChoice,
  washEmployee: requiredChoice,
  workPrice: { required: false },
  workComment: { required: false },
  partners: { required: false, clearable: true, multiple: true },
  materials: { required: true },
} as const satisfies Record<
  keyof Omit<WorksFormValues, "regularPartners"> | "vehicle",
  FieldSettings & {
    allowCustomValue?: boolean;
    clearable?: boolean;
    multiple?: boolean;
  }
>;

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
