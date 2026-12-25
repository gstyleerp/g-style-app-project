import { Controller, useFormContext, useWatch } from "react-hook-form";
import { ToolsIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { FormField, RequiredMark } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { TextArea } from "../../components/ui/TextArea";
import { TextInput } from "../../components/ui/TextInput";
import { workFields } from "../../config/fields";
import { washWorks } from "../../mocks/referenceData";
import type { WorksFormValues } from "./worksSchema";

export function WorkCard() {
  const {
    register,
    setValue,
    control,
    formState: { errors, isSubmitted },
  } = useFormContext<WorksFormValues>();
  const [work, washGroup, washEmployee] = useWatch({
    control,
    name: ["work", "washGroup", "washEmployee"],
  });
  const isWash = washWorks.includes(work);

  function choice(
    name: "work" | "washGroup" | "washEmployee",
    placeholder: string,
    label?: string,
    disabled = false,
  ) {
    const settings = workFields[name];
    const required = settings.required && !disabled;
    return (
      <FormField
        label={label}
        htmlFor={name}
        required={required}
        error={errors[name]?.message}
      >
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <SelectField
              {...settings}
              id={name}
              required={required}
              placeholder={placeholder}
              disabled={disabled}
              invalid={!!errors[name]}
              inputRef={field.ref}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(value) => {
                field.onChange(value);
                if (name === "work" && !washWorks.includes(value)) {
                  setValue("washGroup", "", { shouldValidate: isSubmitted });
                  setValue("washEmployee", "", { shouldValidate: isSubmitted });
                }
              }}
            />
          )}
        />
      </FormField>
    );
  }

  return (
    <Card>
      <SectionTitle icon={<ToolsIcon />}>
        <label htmlFor="work">
          Работа
          <RequiredMark required={workFields.work.required} />
        </label>
      </SectionTitle>
      {choice("work", "Выберите работу")}
      {isWash && (
        <div>
          {choice(
            "washGroup",
            "Выберите группу работ",
            "Для каких работ выполняется Мойка:",
            !!washEmployee,
          )}
          {choice("washEmployee", "Выберите сотрудника", "Мойка для Своих:", !!washGroup)}
        </div>
      )}

      <FormField
        label="Стоимость работы:"
        htmlFor="workPrice"
        required={workFields.workPrice.required}
        error={errors.workPrice?.message}
      >
        <TextInput
          id="workPrice"
          required={workFields.workPrice.required}
          inputMode="decimal"
          placeholder="--- Введите сумму ---"
          aria-invalid={!!errors.workPrice}
          {...register("workPrice")}
        />
      </FormField>
      <FormField
        label="Комментарий:"
        htmlFor="workComment"
        required={workFields.workComment.required}
        error={errors.workComment?.message}
      >
        <TextArea
          id="workComment"
          required={workFields.workComment.required}
          aria-invalid={!!errors.workComment}
          placeholder="--- Введите комментарий ---"
          {...register("workComment")}
        />
      </FormField>
    </Card>
  );
}
