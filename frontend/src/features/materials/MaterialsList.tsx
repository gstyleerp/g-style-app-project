import { useFieldArray, useFormContext } from "react-hook-form";
import { AddMaterialButton } from "../../components/ui/AddMaterialButton";
import { FieldError } from "../../components/ui/FieldError";
import { MaterialItem, type MaterialsKind } from "./MaterialItem";
import { createEmptyMaterial, type MaterialsFormValues } from "./materialSchema";

interface MaterialsListProps {
  kind: MaterialsKind;
}

export function MaterialsList({ kind }: MaterialsListProps) {
  const {
    control,
    formState: { errors },
  } = useFormContext<MaterialsFormValues>();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "materials",
  });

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
            kind={kind}
            onRemove={() => handleRemove(index)}
          />
        ))}
      </div>
      <AddMaterialButton onClick={() => append(createEmptyMaterial())} />
      <FieldError message={errors.materials?.root?.message} />
    </>
  );
}
