import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { PersonIcon } from "../../assets/icons";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { readDraft, useSaveDraftOnUnmount } from "../../hooks/useFormDraft";
import { useHistoryStore } from "../../store/useHistoryStore";
import { useSessionStore } from "../../store/useSessionStore";
import { useToastStore } from "../../store/useToastStore";
import { formatDateTime, parseNumber } from "../../utils/format";
import { createId } from "../../utils/id";
import { summarizeMaterials } from "../materials/materialUtils";
import { MonthlySummary } from "./MonthlySummary";
import { RequiredMark } from "../../components/ui/FormField";
import { FieldError } from "../../components/ui/FieldError";
import { SelectField } from "../../components/ui/SelectField";
import { workFields } from "../../config/fields";
import { useVehicleIdentify } from "./useVehicleIdentify";
import { useWorksStore } from "./useWorksStore";
import { VehicleCard } from "./VehicleCard";
import { WorkCard } from "./WorkCard";
import { WorkMaterialsCard } from "./WorkMaterialsCard";
import {
  createWorksDefaults,
  getWorksToast,
  worksSchema,
  type WorksFormValues,
} from "./worksSchema";

export function WorksPage() {
  const notify = useToastStore((state) => state.notify);
  const user = useSessionStore((state) => state.user);
  const addWork = useHistoryStore((state) => state.addWork);
  const { previousPartners, setPreviousPartners } = useWorksStore();

  const [defaultValues] = useState(() =>
    readDraft("works", createWorksDefaults(previousPartners)),
  );
  const form = useForm<WorksFormValues>({
    resolver: zodResolver(worksSchema),
    defaultValues,
  });
  const vehicle = useVehicleIdentify(form);
  useSaveDraftOnUnmount("works", form);

  const resetForm = (partners: string[]) => {
    vehicle.reset();
    form.reset(createWorksDefaults(partners));
  };

  const onSubmit = (values: WorksFormValues) => {
    if (!user) return;
    const { date, time } = formatDateTime(new Date());
    const { materialCount, kosyakAmount } = summarizeMaterials(values.materials);

    setPreviousPartners(values.partners);
    addWork({
      id: createId(),
      kind: "work",
      date,
      time,
      employees: [user.employee, ...values.partners],
      workName: values.work,
      hasKosyak: values.materials.some((material) => material.kosyak),
      amount: parseNumber(values.workPrice),
      model: values.model,
      plate: values.plate.trim(),
      vin: values.vin.trim(),
      materialCount,
      kosyakAmount,
    });
    resetForm(values.partners);
    notify("Работа сохранена в прототипе");
  };

  return (
    <section aria-label="Работы">
      <MonthlySummary />
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit, (errors) => notify(getWorksToast(errors)))}
        >
          <VehicleCard vehicle={vehicle} />
          <WorkCard />
          <Card>
            <SectionTitle icon={<PersonIcon />}>
              <label htmlFor="partners">
                Напарники
                <RequiredMark required={workFields.partners.required} />
              </label>
            </SectionTitle>
            <Controller
              control={form.control}
              name="partners"
              render={({ field, fieldState }) => (
                <SelectField
                  {...workFields.partners}
                  id="partners"
                  placeholder="Выберите напарников"
                  inputRef={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                />
              )}
            />
            <FieldError message={form.formState.errors.partners?.message} />
          </Card>
          <WorkMaterialsCard />
          <div className="mt-1 grid grid-cols-2 gap-3">
            <Button onClick={() => resetForm(previousPartners)}>Сбросить</Button>
            <Button type="submit" variant="primary">
              Сохранить
            </Button>
          </div>
        </form>
      </FormProvider>
    </section>
  );
}
