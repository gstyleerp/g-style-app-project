import { useFormContext } from "react-hook-form";
import { Card } from "../../components/ui/Card";
import { FormField } from "../../components/ui/FormField";
import { SelectField } from "../../components/ui/SelectField";
import { TextInput } from "../../components/ui/TextInput";
import { currencies } from "../../mocks/referenceData";
import type { AdvanceFormValues } from "./advanceSchema";

export function AdvanceMoneyCard() {
  const {
    register,
    formState: { errors },
  } = useFormContext<AdvanceFormValues>();

  return (
    <Card>
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-2">
        <FormField flush label="Деньгами:" htmlFor="advanceCash" error={errors.cash?.message}>
          <TextInput
            id="advanceCash"
            inputMode="decimal"
            placeholder="Введите сумму аванса"
            aria-invalid={!!errors.cash}
            {...register("cash")}
          />
        </FormField>
        <FormField flush label="Валюта" htmlFor="currency" error={errors.currency?.message}>
          <SelectField id="currency" aria-invalid={!!errors.currency} {...register("currency")}>
            <option value="">Валюта</option>
            {currencies.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </SelectField>
        </FormField>
      </div>
    </Card>
  );
}
