import { useId } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { CheckBoxTile } from "../../components/ui/CheckBoxTile";
import { FormField } from "../../components/ui/FormField";
import { SelectField } from "../../components/ui/SelectField";
import { TextInput } from "../../components/ui/TextInput";
import { catalog } from "../../mocks/referenceData";
import { cx } from "../../utils/cx";
import { formatNumber } from "../../utils/format";
import type { MaterialsFormValues } from "./materialSchema";
import { findCatalogMaterial, lineTotal } from "./materialUtils";

export type MaterialsKind = "work" | "advance";

interface MaterialItemProps {
  index: number;
  kind: MaterialsKind;
  onRemove: () => void;
}

export function MaterialItem({ index, kind, onRemove }: MaterialItemProps) {
  const isAdvance = kind === "advance";
  const uid = useId();
  const {
    register,
    setValue,
    control,
    formState: { errors },
  } = useFormContext<MaterialsFormValues>();

  const nameField = `materials.${index}.name` as const;
  const nrField = `materials.${index}.nr` as const;
  const qtyField = `materials.${index}.qty` as const;

  const [name, qty] = useWatch({ control, name: [nameField, qtyField] });
  const selected = findCatalogMaterial(name ?? "");
  const total = lineTotal({ name: name ?? "", qty: qty ?? "" });
  const itemErrors = errors.materials?.[index];

  return (
    <div className="relative mb-2.5 rounded-[11px] border border-field-line bg-[rgba(18,27,40,.9)] p-2.5">
      <div className="mb-2 flex min-h-[34px] items-center justify-between gap-2">
        <div className="text-xs leading-[1.2] text-[#d8e1ed]">
          Материал {index + 1}
        </div>
        <div className="flex items-center gap-[9px]">
          {!isAdvance && (
            <div className="flex items-center gap-2 text-xs text-[#aebbd0]">
              <span>Косяк</span>
              <CheckBoxTile
                aria-label="Косяк"
                {...register(`materials.${index}.kosyak`)}
              />
            </div>
          )}
          <button
            type="button"
            aria-label="Удалить материал"
            onClick={onRemove}
            className="size-[30px] cursor-pointer rounded-lg border border-field-line bg-[#121b27] text-[22px] leading-none text-danger"
          >
            ×
          </button>
        </div>
      </div>

      <FormField error={itemErrors?.name?.message}>
        <SelectField
          aria-label="Материал"
          aria-invalid={!!itemErrors?.name}
          {...register(nameField, {
            onChange: () => setValue(nrField, ""),
          })}
        >
          <option value="">--- выберите материал ---</option>
          {catalog.map((material) => (
            <option key={material.name} value={material.name}>
              {material.name}
            </option>
          ))}
        </SelectField>
      </FormField>

      <div
        className={cx(
          "mt-2 grid items-start gap-2",
          isAdvance
            ? "grid-cols-[minmax(0,1.05fr)_minmax(0,.75fr)_minmax(0,.9fr)_minmax(0,.9fr)] narrow:gap-1"
            : "grid-cols-[minmax(0,1.3fr)_minmax(0,.7fr)]",
        )}
      >
        <FormField
          flush
          compactLabel={isAdvance}
          label="NR"
          htmlFor={`${uid}-nr`}
          error={itemErrors?.nr?.message}
        >
          <SelectField
            id={`${uid}-nr`}
            aria-invalid={!!itemErrors?.nr}
            className="pr-6! pl-2! text-center [text-align-last:center] [&>option]:text-center"
            chevronClassName={isAdvance ? "right-2!" : undefined}
            {...register(nrField)}
          >
            <option value="">NR</option>
            {selected?.nrs.map((nr) => (
              <option key={nr} value={nr}>
                {nr}
              </option>
            ))}
          </SelectField>
        </FormField>

        <FormField
          flush
          compactLabel={isAdvance}
          label="Кол-во"
          htmlFor={`${uid}-qty`}
          error={itemErrors?.qty?.message}
        >
          <TextInput
            id={`${uid}-qty`}
            inputMode="decimal"
            placeholder="—"
            aria-invalid={!!itemErrors?.qty}
            className="px-2! text-center"
            {...register(qtyField)}
          />
        </FormField>

        {isAdvance && (
          <>
            <FormField flush compactLabel label="Цена" htmlFor={`${uid}-price`}>
              <TextInput
                id={`${uid}-price`}
                readOnly
                className="px-[5px]!"
                value={selected ? formatNumber(selected.price) : ""}
              />
            </FormField>
            <FormField flush compactLabel label="Ст-сть" htmlFor={`${uid}-total`}>
              <TextInput
                id={`${uid}-total`}
                readOnly
                className="px-[5px]!"
                value={total !== null ? formatNumber(total) : ""}
              />
            </FormField>
          </>
        )}
      </div>
    </div>
  );
}
