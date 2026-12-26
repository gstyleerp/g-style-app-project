import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { Button } from "../../components/ui/Button";
import { ERROR_MESSAGES } from "../../config/errors";
import { readDraft, useSaveDraftOnUnmount } from "../../hooks/useFormDraft";
import { useHistoryStore } from "../../store/useHistoryStore";
import { useSessionStore } from "../../store/useSessionStore";
import { useToastStore } from "../../store/useToastStore";
import { formatDateTime } from "../../utils/format";
import { MonthlySummary } from "./MonthlySummary";
import { savePartners } from "./partnerCache";
import { PartnersCard } from "./PartnersCard";
import { VehicleCard } from "./VehicleCard";
import { WorkCard } from "./WorkCard";
import { loadWorkCatalog, type WorkCatalog } from "./workCatalog";
import { WorkMaterialsCard } from "./WorkMaterialsCard";
import { workRecord } from "./workRecord";
import {
  createWorksDefaults,
  getWorksToast,
  worksSchema,
  type WorksFormValues,
} from "./worksSchema";

export function WorksPage() {
  const user = useSessionStore((state) => state.user);
  const [catalog, setCatalog] = useState<WorkCatalog | null>();
  useEffect(() => {
    if (!user) return;
    let active = true;
    loadWorkCatalog(user).then(
      (data) => {
        if (active) setCatalog(data);
      },
      () => {
        if (active) setCatalog(null);
      },
    );
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <section aria-label="Работы">
      <MonthlySummary />
      {catalog === undefined && <p role="status">Загрузка справочников…</p>}
      {catalog === null && <p role="alert">{ERROR_MESSAGES.DIRECTORIES_LOAD_FAILED}</p>}
      {catalog && <WorksForm catalog={catalog} />}
    </section>
  );
}

function WorksForm({ catalog }: { catalog: WorkCatalog }) {
  const notify = useToastStore((state) => state.notify);
  const addWork = useHistoryStore((state) => state.addWork);
  const [defaultValues] = useState(() => readDraft("works", createWorksDefaults(catalog)));
  const form = useForm<WorksFormValues>({
    resolver: zodResolver(worksSchema(catalog)),
    defaultValues,
  });
  const [group, partners] = useWatch({
    control: form.control,
    name: ["serviceGroup", "partners"],
  });
  useSaveDraftOnUnmount("works", form);

  const resetForm = () => form.reset(createWorksDefaults(catalog));

  const onSubmit = (values: WorksFormValues) => {
    const now = new Date();
    const record = workRecord(values, catalog, now);
    const defects = record.materials.filter((item) => item.defectAtMasterExpense);
    addWork({
      id: record.recordID,
      kind: "work",
      ...formatDateTime(now),
      employees: record.Master,
      workName: record.Services,
      hasKosyak: defects.length > 0,
      amount: record.orderWorkCost ?? 0,
      model: record.carBrandModel,
      plate: record.plateNumber ?? "",
      vin: record.vin ?? "",
      materialCount: record.materials.length,
      kosyakAmount: defects.reduce((sum, item) => sum + (item.materialCost ?? 0), 0),
    });
    console.log(record);
    try {
      savePartners(catalog, values.serviceGroup, values.partners);
      notify("Работа сохранена в прототипе");
    } catch {
      notify("Работа сохранена, но не удалось запомнить напарников");
    }
    resetForm();
  };

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit, (errors) => notify(getWorksToast(errors)))}
      >
        <VehicleCard catalog={catalog} />
        <WorkCard catalog={catalog} />
        <PartnersCard catalog={catalog} group={group} />
        {catalog.materialWriteOff && (
          <WorkMaterialsCard options={catalog.materials(group, partners)} />
        )}
        <div className="mt-1 grid grid-cols-2 gap-3">
          <Button onClick={resetForm}>Сбросить</Button>
          <Button type="submit" variant="primary">
            Сохранить
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
