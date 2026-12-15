import { useFormContext, useWatch } from "react-hook-form";
import { ToolsIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { FormField } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { TextArea } from "../../components/ui/TextArea";
import { TextInput } from "../../components/ui/TextInput";
import {
  employees,
  washGroups,
  washWorks,
  works,
} from "../../mocks/referenceData";
import type { WorksFormValues } from "./worksSchema";

export function WorkCard() {
  const {
    register,
    setValue,
    control,
    formState: { errors },
  } = useFormContext<WorksFormValues>();
  const [work, washGroup, washEmployee] = useWatch({
    control,
    name: ["work", "washGroup", "washEmployee"],
  });
  const isWash = washWorks.includes(work);

  return (
    <Card>
      <SectionTitle icon={<ToolsIcon />}>Работа</SectionTitle>
      <FormField error={errors.work?.message}>
        <SelectField
          aria-label="Работа"
          aria-invalid={!!errors.work}
          {...register("work", {
            onChange: (event) => {
              if (!washWorks.includes(event.target.value)) {
                setValue("washGroup", "");
                setValue("washEmployee", "");
              }
            },
          })}
        >
          <option value="">--- выберите работу ---</option>
          {works.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
      </FormField>

      {isWash && (
        <div>
          <FormField label="Для каких работ выполняется Мойка:" htmlFor="washGroup">
            <SelectField
              id="washGroup"
              disabled={!!washEmployee}
              {...register("washGroup", {
                onChange: (event) => {
                  if (event.target.value) setValue("washEmployee", "");
                },
              })}
            >
              <option value="">--- выберите группу работ ---</option>
              {washGroups.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </SelectField>
          </FormField>
          <FormField label="Мойка для Своих:" htmlFor="washEmployee">
            <SelectField
              id="washEmployee"
              disabled={!!washGroup}
              {...register("washEmployee", {
                onChange: (event) => {
                  if (event.target.value) setValue("washGroup", "");
                },
              })}
            >
              <option value="">--- выберите сотрудника ---</option>
              {employees.map((employee) => (
                <option key={employee} value={employee}>
                  {employee}
                </option>
              ))}
            </SelectField>
          </FormField>
        </div>
      )}

      <FormField label="Стоимость работы:" htmlFor="workPrice" error={errors.workPrice?.message}>
        <TextInput
          id="workPrice"
          inputMode="decimal"
          placeholder="--- Введите сумму ---"
          aria-invalid={!!errors.workPrice}
          {...register("workPrice")}
        />
      </FormField>
      <FormField label="Комментарий:" htmlFor="workComment">
        <TextArea
          id="workComment"
          placeholder="--- Введите комментарий ---"
          {...register("workComment")}
        />
      </FormField>
    </Card>
  );
}
