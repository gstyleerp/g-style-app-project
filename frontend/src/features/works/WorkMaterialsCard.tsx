import { RequiredMark } from "../../components/ui/FormField";
import { workFields } from "../../config/fields";
import { BoxIcon } from "../../assets/icons";
import { Card } from "../../components/ui/Card";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { MaterialsList } from "../materials/MaterialsList";

export function WorkMaterialsCard() {
  return (
    <Card>
      <SectionTitle icon={<BoxIcon />}>
        Материалы
        <RequiredMark required={workFields.materials.required} />
      </SectionTitle>
      <div className="mb-3.5 text-[13px] leading-[1.4] text-[#b4c0d1]">
        Списание материалов по данной работе
      </div>
      <MaterialsList kind="work" />
    </Card>
  );
}
