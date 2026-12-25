import { RequiredMark } from "../../components/ui/FormField";
import { advanceFields } from "../../config/fields";
import { useFormContext, useWatch } from "react-hook-form";
import { BoxIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { TextInput } from "../../components/ui/TextInput";
import { formatNumber } from "../../utils/format";
import { MaterialsList } from "../materials/MaterialsList";
import { materialsTotal } from "../materials/materialUtils";
import type { AdvanceFormValues } from "./advanceSchema";

export function AdvanceMaterialsCard() {
  const { control } = useFormContext<AdvanceFormValues>();
  const materials = useWatch({ control, name: "materials" });
  const total = materialsTotal(materials);

  return (
    <Card>
      <div className="mb-3.5 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-2">
        <SectionTitle compact icon={<BoxIcon />} className="narrow:gap-1.5 narrow:text-[15px]">
          Материалом:
          <RequiredMark required={advanceFields.materials.required} />
        </SectionTitle>
        <TextInput
          readOnly
          aria-label="Общая стоимость материалов"
          className="px-2! tabular-nums"
          value={total !== null ? formatNumber(total) : ""}
        />
      </div>
      <MaterialsList kind="advance" />
    </Card>
  );
}
