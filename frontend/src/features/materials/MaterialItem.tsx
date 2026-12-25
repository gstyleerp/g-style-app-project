import { useId } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { CheckBoxTile } from "../../components/ui/CheckBoxTile";
import { FormField, RequiredMark } from "../../components/ui/FormField";
import { SelectField } from "../../components/ui/SelectField";
import { TextInput } from "../../components/ui/TextInput";
import { materialFields } from "../../config/fields";
import { FieldError } from "../../components/ui/FieldError";
import { cx } from "../../utils/cx";
import { formatNumber } from "../../utils/format";
import { isMaterialEmpty, type MaterialsFormValues } from "./materialSchema";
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
    formState: { errors, isSubmitted },
  } = useFormContext<MaterialsFormValues>();

  const nameField = `materials.${index}.name` as const;
  const nrField = `materials.${index}.nr` as const;
  const qtyField = `materials.${index}.qty` as const;
  const kosyakField = `materials.${index}.kosyak` as const;

  const item = useWatch({ control, name: `materials.${index}` });
  const { name, qty } = item;
  const active = !isMaterialEmpty(item);
  const requireName = active && materialFields.name.required;
  const requireNr = active && materialFields.nr.required;
  const requireQty = active && materialFields.qty.required;
  const requireKosyak = active && !isAdvance && materialFields.kosyak.required;
  const selected = findCatalogMaterial(name ?? "");
  const total = lineTotal({ name: name ?? "", qty: qty ?? "" });
  const itemErrors = errors.materials?.[index];

  return (
    <div className="relative mb-2.5 rounded-[11px] border border-field-line bg-[rgba(18,27,40,.9)] p-2.5">
      <div className="mb-2 flex min-h-8.5 items-center justify-between gap-2">
        <div className="text-xs leading-[1.2] text-[#d8e1ed]">
          <label htmlFor={uid}>
            Материал {index + 1}
            <RequiredMark required={requireName} />
          </label>
        </div>
        <div className="flex items-center gap-2.25">
          {!isAdvance && (
            <div className="flex items-center gap-2 text-xs text-[#aebbd0]">
              <span>
                Косяк
                <RequiredMark required={requireKosyak} />
              </span>
              <CheckBoxTile
                aria-label="Косяк"
                required={requireKosyak}
                {...register(kosyakField, { deps: [nameField, nrField, qtyField] })}
              />
            </div>
          )}
          <button
            type="button"
            aria-label="Удалить материал"
            onClick={onRemove}
            className="size-7.5 cursor-pointer rounded-lg border border-field-line bg-[#121b27] text-[22px] leading-none text-danger"
          >
            ×
          </button>
        </div>
      </div>

      <FieldError message={itemErrors?.kosyak?.message} />
      <FormField error={itemErrors?.name?.message}>
        <Controller
          name={nameField}
          rules={{ deps: [qtyField, kosyakField] }}
          control={control}
          render={({ field }) => (
            <SelectField
              {...materialFields.name}
              required={requireName}
              id={uid}
              placeholder="Выберите материал"
              invalid={!!itemErrors?.name}
              inputRef={field.ref}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(value) => {
                field.onChange(value);
                setValue(nrField, "", { shouldValidate: isSubmitted });
              }}
            />
          )}
        />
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
          required={requireNr}
          htmlFor={`${uid}-nr`}
          error={itemErrors?.nr?.message}
        >
          <Controller
            name={nrField}
            rules={{ deps: [nameField, qtyField, kosyakField] }}
            control={control}
            render={({ field }) => (
              <SelectField
                {...materialFields.nr}
                id={`${uid}-nr`}
                compact
                required={requireNr}
                options={selected?.nrs ?? []}
                placeholder="NR"
                inputRef={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={!!itemErrors?.nr}
              />
            )}
          />
        </FormField>

        <FormField
          flush
          compactLabel={isAdvance}
          label="Кол-во"
          required={requireQty}
          htmlFor={`${uid}-qty`}
          error={itemErrors?.qty?.message}
        >
          <TextInput
            id={`${uid}-qty`}
            inputMode="decimal"
            required={requireQty}
            placeholder="—"
            aria-invalid={!!itemErrors?.qty}
            className="px-2! text-center"
            {...register(qtyField, { deps: [nameField, nrField, kosyakField] })}
          />
        </FormField>

        {isAdvance && (
          <>
            <FormField flush compactLabel label="Цена" htmlFor={`${uid}-price`}>
              <TextInput
                id={`${uid}-price`}
                readOnly
                className="px-1.25!"
                value={selected ? formatNumber(selected.price) : ""}
              />
            </FormField>
            <FormField flush compactLabel label="Ст-сть" htmlFor={`${uid}-total`}>
              <TextInput
                id={`${uid}-total`}
                readOnly
                className="px-1.25!"
                value={total !== null ? formatNumber(total) : ""}
              />
            </FormField>
          </>
        )}
      </div>
    </div>
  );
}
