import { Chevron } from "../../components/ui/Chevron";
import { employees } from "../../mocks/referenceData";

interface PartnerPickerProps {
  value: string[];
  open: boolean;
  onChange: (partners: string[]) => void;
  onOpenChange: (open: boolean) => void;
}

export function PartnerPicker({
  value,
  open,
  onChange,
  onOpenChange,
}: PartnerPickerProps) {
  const toggle = (employee: string, checked: boolean) => {
    const next = checked
      ? [...value, employee]
      : value.filter((item) => item !== employee);
    onChange(employees.filter((item) => next.includes(item)));
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="relative block min-h-11 w-full cursor-pointer rounded-[10px] border border-field-line bg-field py-2.5 pr-8 pl-3 text-left text-[#b9c4d4] [overflow-wrap:anywhere]"
      >
        <span>{value.join(", ") || "--- Выберите напарника ---"}</span>
        <Chevron />
      </button>
      {open && (
        <div className="mt-[7px] rounded-[10px] border border-line bg-field px-2.5 py-[5px]">
          {employees.map((employee) => (
            <label
              key={employee}
              className="flex cursor-pointer items-center gap-2.5 py-[9px] text-[14px]"
            >
              <input
                type="checkbox"
                className="m-0 size-[18px] accent-accent"
                checked={value.includes(employee)}
                onChange={(event) => toggle(employee, event.target.checked)}
              />
              {employee}
            </label>
          ))}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-[35px] w-full cursor-pointer rounded-lg border border-line bg-[#121b29] text-accent"
          >
            Готово
          </button>
        </div>
      )}
    </div>
  );
}
