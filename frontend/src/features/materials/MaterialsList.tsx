import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { AddMaterialButton } from "../../components/ui/AddMaterialButton";
import { FieldError } from "../../components/ui/FieldError";
import { MaterialItem, type MaterialsMode } from "./MaterialItem";
import { createEmptyMaterial, type MaterialsFormValues } from "./materialSchema";
import { materialErrors, MAX_MATERIALS, newWorkMaterial } from "../works/workMaterials";

export function MaterialsList(mode: MaterialsMode) {
  const { options } = mode;
  const {
    control,
    formState: { errors },
  } = useFormContext<MaterialsFormValues>();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "materials",
  });

  const items = useWatch({ control, name: "materials" });
  const issues = options ? materialErrors(items, options) : [];
  const disabled =
    options &&
    (options.disabled ||
      fields.length >= MAX_MATERIALS ||
      issues.some((errors) => Object.keys(errors).length > 0));

  // Последний материал не удаляется, а заменяется пустым.
  const handleRemove = (index: number) =>
    fields.length === 1 ? replace([createEmptyMaterial()]) : remove(index);

  return (
    <>
      <div>
        {fields.map((field, index) => (
          <MaterialItem
            key={field.id}
            index={index}
            {...mode}
            quantityError={items[index]?.qty ? issues[index]?.qty : undefined}
            onRemove={() => handleRemove(index)}
          />
        ))}
      </div>
      <AddMaterialButton
        className="disabled:cursor-not-allowed disabled:opacity-45"
        disabled={disabled}
        onClick={() => append(options ? newWorkMaterial(options) : createEmptyMaterial())}
      />
      <FieldError message={errors.materials?.root?.message} />
    </>
  );
}
