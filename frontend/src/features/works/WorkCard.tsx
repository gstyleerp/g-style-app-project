import { Controller, useFormContext, useWatch } from "react-hook-form";
import { ToolsIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { decimalInput } from "../../components/ui/decimalInput";
import { FormField, RequiredMark } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { TextArea } from "../../components/ui/TextArea";
import { TextInput } from "../../components/ui/TextInput";
import { workFields } from "../../config/fields";
import { isWash, only, type WorkCatalog } from "./workCatalog";
import { newWorkMaterial, roundInput } from "./workMaterials";
import type { WorksFormValues } from "./worksSchema";

export function WorkCard({ catalog }: { catalog: WorkCatalog }) {
  const {
    register,
    getValues,
    trigger,
    setValue,
    control,
    formState: { errors, isSubmitted },
  } = useFormContext<WorksFormValues>();
  const [work, serviceGroup, washGroup, washEmployee] = useWatch({
    control,
    name: ["work", "serviceGroup", "washGroup", "washEmployee"],
  });
  const groups = catalog.groups(work);

  function changeGroup(group: string) {
    setValue("serviceGroup", group);
    setValue("washGroup", "");
    setValue("washEmployee", "");
    setValue("regularPartners", false);
    setValue("partners", []);
    if (catalog.materialWriteOff) {
      setValue("materials", [newWorkMaterial(catalog.materials(group, []))]);
    }
  }

  function choice(
    name: "work" | "serviceGroup" | "washGroup" | "washEmployee",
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
              options={name === "serviceGroup" ? groups : catalog[name]}
              allowReselect={name === "work"}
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
                if (name === "work") {
                  changeGroup(only(catalog.groups(value)));
                } else if (name === "serviceGroup") {
                  changeGroup(value);
                } else if (value) {
                  setValue(name === "washGroup" ? "washEmployee" : "washGroup", "");
                }
                if (isSubmitted) void trigger();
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
      {choice("serviceGroup", "Выберите группу работ", "Группа Работ:", !work)}
      {isWash(serviceGroup) && (
        <div>
          {choice(
            "washGroup",
            "Выберите работу для мойки",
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
          {...decimalInput(() => getValues("workPrice"))}
          placeholder="--- Введите сумму ---"
          aria-invalid={!!errors.workPrice}
          {...register("workPrice", {
            onBlur: (event) => {
              setValue("workPrice", roundInput(event.target.value), {
                shouldValidate: isSubmitted,
              });
            },
          })}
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
          maxLength={500}
          required={workFields.workComment.required}
          aria-invalid={!!errors.workComment}
          placeholder="--- Введите комментарий ---"
          {...register("workComment")}
        />
      </FormField>
    </Card>
  );
}
