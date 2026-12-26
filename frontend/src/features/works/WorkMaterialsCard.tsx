import { RequiredMark } from "../../components/ui/FormField";
import { workFields } from "../../config/fields";
import { BoxIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { MaterialsList } from "../materials/MaterialsList";
import type { WorkMaterials } from "./workCatalog";

export function WorkMaterialsCard({ options }: { options: WorkMaterials }) {
  return (
    <Card>
      <SectionTitle icon={<BoxIcon />}>
        Материалы
        <RequiredMark required={workFields.materials.required} />
      </SectionTitle>
      <div role="status" className="mb-3.5 text-[13px] leading-[1.4] text-[#b4c0d1]">
        {!options.disabled && !options.names.length
          ? "Нет доступных материалов в ваших зонах хранения"
          : "Списание материалов по данной работе"}
      </div>
      <MaterialsList kind="work" options={options} />
    </Card>
  );
}
