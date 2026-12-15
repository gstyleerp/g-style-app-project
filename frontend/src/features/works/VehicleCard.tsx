import { useRef, useState, type ChangeEvent, type FocusEvent } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { CarIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { FieldError } from "../../components/ui/FieldError";
import { FormField } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { SelectField } from "../../components/ui/SelectField";
import { useDismiss } from "../../hooks/useDismiss";
import { cars, models } from "../../mocks/referenceData";
import type { VehicleIdentify, VehicleKey } from "./useVehicleIdentify";
import { VehiclePicker } from "./VehiclePicker";
import type { WorksFormValues } from "./worksSchema";

interface VehicleCardProps {
  vehicle: VehicleIdentify;
}

export function VehicleCard({ vehicle }: VehicleCardProps) {
  const {
    register,
    setValue,
    control,
    formState: { errors, isSubmitted },
  } = useFormContext<WorksFormValues>();
  const [openKey, setOpenKey] = useState<VehicleKey | null>(null);
  const pickersRef = useRef<HTMLDivElement>(null);
  const focusValue = useRef("");
  const closePickers = () => setOpenKey(null);
  useDismiss(pickersRef, openKey !== null, closePickers);

  const [plate, vin] = useWatch({ control, name: ["plate", "vin"] });

  const inputProps = (key: VehicleKey) => {
    const field = register(key, key === "vin" ? { deps: ["plate"] } : undefined);
    return {
      ...field,
      onFocus: (event: FocusEvent<HTMLInputElement>) => {
        focusValue.current = event.currentTarget.value;
      },
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        void field.onChange(event);
        const value = event.currentTarget.value.trim().toUpperCase();
        if (cars.some((car) => car[key].toUpperCase() === value)) {
          vehicle.identify(key, event.currentTarget.value, isSubmitted);
        }
      },
      // Аналог события change из макета: срабатывает при завершении правки значения.
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        void field.onBlur(event);
        if (event.currentTarget.value !== focusValue.current) {
          vehicle.identify(key, event.currentTarget.value, isSubmitted);
        }
      },
    };
  };

  const select = (key: VehicleKey, value: string) => {
    setValue(key, value, { shouldValidate: isSubmitted });
    vehicle.identify(key, value, isSubmitted);
    closePickers();
  };

  const toggle = (key: VehicleKey) =>
    setOpenKey((current) => (current === key ? null : key));

  return (
    <Card>
      <SectionTitle icon={<CarIcon />}>Автомобиль</SectionTitle>
      <div
        ref={pickersRef}
        className="mb-[11px] grid grid-cols-[minmax(0,.85fr)_minmax(0,1.35fr)] gap-2"
      >
        <FormField flush label="Гос №" htmlFor="plate">
          <VehiclePicker
            id="plate"
            label="Гос №"
            options={cars.map((car) => car.plate)}
            currentValue={plate}
            open={openKey === "plate"}
            inputProps={inputProps("plate")}
            onToggle={() => toggle("plate")}
            onSelect={(value) => select("plate", value)}
          />
        </FormField>
        <FormField flush label="VIN Cod" htmlFor="vin">
          <VehiclePicker
            id="vin"
            label="VIN Cod"
            align="right"
            options={cars.map((car) => car.vin)}
            currentValue={vin}
            open={openKey === "vin"}
            inputProps={inputProps("vin")}
            onToggle={() => toggle("vin")}
            onSelect={(value) => select("vin", value)}
          />
        </FormField>
        <div className="col-span-2 empty:hidden">
          <FieldError message={errors.plate?.message} />
        </div>
      </div>

      <FormField label="Марка, модель" htmlFor="model" error={errors.model?.message}>
        <SelectField id="model" aria-invalid={!!errors.model} {...register("model")}>
          <option value="">--- Марка, модель ---</option>
          {models.map((model) => (
            <option key={model} value={model}>
              {model}
            </option>
          ))}
        </SelectField>
      </FormField>
    </Card>
  );
}
