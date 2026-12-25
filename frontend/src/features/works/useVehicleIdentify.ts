import { useCallback, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { cars } from "../../mocks/referenceData";
import type { WorksFormValues } from "./worksSchema";

export type VehicleKey = "plate" | "vin";

export function findVehicle(key: VehicleKey, rawValue: string) {
  const value = rawValue.trim().toUpperCase();
  return cars.find((car) => car[key].toUpperCase() === value);
}

export interface VehicleIdentify {
  /** Подбирает автомобиль по введённому Гос № / VIN и заполняет связанные поля. */
  identify: (key: VehicleKey, rawValue: string, validate: boolean) => void;
  reset: () => void;
}

export function useVehicleIdentify({
  getValues,
  setValue,
}: Pick<UseFormReturn<WorksFormValues>, "getValues" | "setValue">): VehicleIdentify {
  const lastVehicle = useRef<Record<VehicleKey, string>>({
    plate: getValues("plate"),
    vin: getValues("vin"),
  });

  const identify = useCallback<VehicleIdentify["identify"]>(
    (key, rawValue, validate) => {
      const other: VehicleKey = key === "plate" ? "vin" : "plate";
      const value = rawValue.trim();
      const found = findVehicle(key, value);
      const set = (name: keyof WorksFormValues, next: string) =>
        setValue(name, next, { shouldValidate: validate });

      if (found) {
        set("plate", found.plate);
        set("vin", found.vin);
        set("model", found.model);
      } else if (!value) {
        set(other, "");
        set("model", "");
      } else if (lastVehicle.current[key] && lastVehicle.current[key] !== value) {
        set(other, "");
        set("model", "");
      }

      lastVehicle.current = {
        plate: key === "plate" && !found ? rawValue : getValues("plate"),
        vin: key === "vin" && !found ? rawValue : getValues("vin"),
      };
    },
    [getValues, setValue],
  );

  const reset = useCallback(() => {
    lastVehicle.current = { plate: "", vin: "" };
  }, []);

  return { identify, reset };
}
