import { advanceFields } from "../../config/fields";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { FormField } from "../../components/ui/FormField";
import { TextArea } from "../../components/ui/TextArea";
import { readDraft, useSaveDraftOnUnmount } from "../../hooks/useFormDraft";
import { useHistoryStore } from "../../store/useHistoryStore";
import { useSessionStore } from "../../store/useSessionStore";
import { useToastStore } from "../../store/useToastStore";
import { formatDateTime, isPositiveNumber, parseNumber } from "../../utils/format";
import { createId } from "../../utils/id";
import { materialsTotal, summarizeMaterials } from "../materials/materialUtils";
import { AdvanceMaterialsCard } from "./AdvanceMaterialsCard";
import { AdvanceMoneyCard } from "./AdvanceMoneyCard";
import {
  advanceSchema,
  createAdvanceDefaults,
  getAdvanceToast,
  type AdvanceFormValues,
} from "./advanceSchema";

export function AdvancePage() {
  const notify = useToastStore((state) => state.notify);
  const user = useSessionStore((state) => state.user);
  const addAdvance = useHistoryStore((state) => state.addAdvance);

  const [defaultValues] = useState(() => readDraft("advance", createAdvanceDefaults()));
  const form = useForm<AdvanceFormValues>({
    resolver: zodResolver(advanceSchema),
    defaultValues,
  });
  useSaveDraftOnUnmount("advance", form);

  const onSubmit = (values: AdvanceFormValues) => {
    if (!user) return;
    const { date, time } = formatDateTime(new Date());
    const cash = isPositiveNumber(values.cash) ? parseNumber(values.cash) : 0;

    addAdvance({
      id: createId(),
      kind: "advance",
      date,
      time,
      employees: [user.employee],
      workName: "Аванс",
      hasKosyak: false,
      amount: cash + (materialsTotal(values.materials) ?? 0),
      model: "",
      plate: "",
      vin: "",
      ...summarizeMaterials(values.materials),
    });
    form.reset(createAdvanceDefaults());
    notify("Аванс сохранён в прототипе");
  };

  return (
    <section aria-label="Аванс">
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit, (errors) => notify(getAdvanceToast(errors)))}
        >
          <AdvanceMoneyCard />
          <AdvanceMaterialsCard />
          <Card>
            <FormField
              label="Комментарий:"
              htmlFor="advanceComment"
              required={advanceFields.comment.required}
              error={form.formState.errors.comment?.message}
            >
              <TextArea
                id="advanceComment"
                required={advanceFields.comment.required}
                aria-invalid={!!form.formState.errors.comment}
                placeholder="--- Введите комментарий ---"
                {...form.register("comment")}
              />
            </FormField>
          </Card>
          <div className="mt-1 grid grid-cols-2 gap-3">
            <Button onClick={() => form.reset(createAdvanceDefaults())}>Сбросить</Button>
            <Button type="submit" variant="primary">
              Сохранить
            </Button>
          </div>
        </form>
      </FormProvider>
    </section>
  );
}
