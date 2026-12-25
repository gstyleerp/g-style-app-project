import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { CarIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { FieldError } from "../../components/ui/FieldError";
import { FormField, RequiredMark } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { workFields } from "../../config/fields";
import type { Car } from "../../types/domain";
import { findVehicle, type VehicleIdentify, type VehicleKey } from "./useVehicleIdentify";
import type { WorksFormValues } from "./worksSchema";

export function VehicleCard({ vehicle }: { vehicle: VehicleIdentify }) {
  // Точное совпадение показываем сразу, но до подтверждения Esc отменяет всю правку.
  const [preview, setPreview] = useState<{ key: VehicleKey; car: Car }>();
  const {
    control,
    formState: { errors, isSubmitted },
  } = useFormContext<WorksFormValues>();

  return (
    <Card>
      <SectionTitle icon={<CarIcon />}>
        Автомобиль
        {workFields.vehicle.required &&
          !workFields.plate.required &&
          !workFields.vin.required && (
            <span className="ml-auto text-xs text-muted">
              Гос № или VIN
              <RequiredMark required />
            </span>
          )}
      </SectionTitle>
      <div className="mb-2.75 grid grid-cols-[minmax(0,.85fr)_minmax(0,1.35fr)] gap-2 max-[360px]:grid-cols-1">
        {(["plate", "vin"] as const).map((key) => {
          const label = key === "plate" ? "Гос №" : "VIN Cod";
          return (
            <FormField
              key={key}
              flush
              label={label}
              htmlFor={key}
              required={workFields[key].required}
            >
              <Controller
                name={key}
                control={control}
                rules={{ deps: key === "vin" ? ["plate"] : ["vin"] }}
                render={({ field }) => (
                  <SelectField
                    {...workFields[key]}
                    id={key}
                    placeholder={label}
                    align={key === "vin" ? "right" : "left"}
                    inputRef={field.ref}
                    value={preview && preview.key !== key ? preview.car[key] : field.value}
                    onQueryChange={(query) => {
                      const car = query && findVehicle(key, query);
                      setPreview(car ? { key, car } : undefined);
                    }}
                    invalid={!!errors[key]}
                    onBlur={field.onBlur}
                    onChange={(value) => {
                      field.onChange(value);
                      if (value) vehicle.identify(key, value, isSubmitted);
                    }}
                    onClear={() => vehicle.identify(key, "", isSubmitted)}
                  />
                )}
              />
            </FormField>
          );
        })}
        <div className="col-span-full empty:hidden">
          <FieldError message={errors.plate?.message ?? errors.vin?.message} />
        </div>
      </div>

      <FormField
        label="Марка, модель"
        required={workFields.model.required}
        htmlFor="model"
        error={errors.model?.message}
      >
        <Controller
          name="model"
          control={control}
          render={({ field }) => (
            <SelectField
              {...workFields.model}
              id="model"
              placeholder="Марка, модель"
              inputRef={field.ref}
              value={preview?.car.model ?? field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              invalid={!!errors.model}
            />
          )}
        />
      </FormField>
    </Card>
  );
}
