import { Controller, useFormContext } from "react-hook-form";
import { PersonIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { CheckBoxTile } from "../../components/ui/CheckBoxTile";
import { FieldError } from "../../components/ui/FieldError";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { workFields } from "../../config/fields";
import { readPartners } from "./partnerCache";
import type { WorkCatalog } from "./workCatalog";
import { updateStock } from "./workMaterials";
import type { WorksFormValues } from "./worksSchema";

export function PartnersCard({ catalog, group }: { catalog: WorkCatalog; group: string }) {
  const {
    control,
    getValues,
    setValue,
    trigger,
    formState: { errors, isSubmitted },
  } = useFormContext<WorksFormValues>();

  function changePartners(names: string[]) {
    setValue("partners", names, { shouldDirty: true });
    const options = catalog.materials(group, names);
    getValues("materials").forEach((item, index) => {
      const next = updateStock(item, options);
      if (next !== item) {
        setValue(`materials.${index}.name`, next.name);
        setValue(`materials.${index}.nr`, next.nr);
        setValue(`materials.${index}.qty`, next.qty);
      }
    });
    if (isSubmitted) void trigger(["partners", "materials"]);
  }

  return (
    <Card>
      <SectionTitle icon={<PersonIcon />} className="gap-1.5">
        <label htmlFor="partners">Напарники</label>
        <span className="ml-auto flex items-center gap-2 text-right text-xs text-[#aebbd0] has-disabled:opacity-50">
          <label htmlFor="regularPartners">Постоянный Напарник</label>
          <Controller
            control={control}
            name="regularPartners"
            render={({ field }) => (
              <CheckBoxTile
                id="regularPartners"
                disabled={!group}
                checked={field.value}
                onChange={(event) => {
                  field.onChange(event.target.checked);
                  if (event.target.checked) changePartners(readPartners(catalog, group));
                }}
              />
            )}
          />
        </span>
      </SectionTitle>
      <Controller
        control={control}
        name="partners"
        render={({ field, fieldState }) => (
          <SelectField
            {...workFields.partners}
            options={catalog.partners(group)}
            disabled={!group}
            id="partners"
            placeholder="Выберите напарников"
            inputRef={field.ref}
            value={field.value}
            onChange={changePartners}
            onBlur={field.onBlur}
            invalid={fieldState.invalid}
          />
        )}
      />
      <FieldError message={errors.partners?.message} />
    </Card>
  );
}
