import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Card } from "../../components/ui/Card";
import { FormField } from "../../components/ui/FormField";
import { SelectField } from "../../components/ui/SelectField";
import { TextInput } from "../../components/ui/TextInput";
import { advanceFields, currencyRequired } from "../../config/fields";
import type { AdvanceFormValues } from "./advanceSchema";

export function AdvanceMoneyCard() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<AdvanceFormValues>();

  const required = currencyRequired(useWatch({ control, name: "cash" }));

  return (
    <Card>
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-2">
        <FormField
          flush
          required={advanceFields.cash.required}
          label="Деньгами:"
          htmlFor="advanceCash"
          error={errors.cash?.message}
        >
          <TextInput
            id="advanceCash"
            required={advanceFields.cash.required}
            inputMode="decimal"
            placeholder="Введите сумму аванса"
            aria-invalid={!!errors.cash}
            {...register("cash", { deps: ["currency"] })}
          />
        </FormField>
        <FormField
          flush
          required={required}
          label="Валюта"
          htmlFor="currency"
          error={errors.currency?.message}
        >
          <Controller
            name="currency"
            control={control}
            render={({ field }) => (
              <SelectField
                {...advanceFields.currency}
                id="currency"
                required={required}
                placeholder="Валюта"
                align="right"
                inputRef={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={!!errors.currency}
              />
            )}
          />
        </FormField>
      </div>
    </Card>
  );
}
