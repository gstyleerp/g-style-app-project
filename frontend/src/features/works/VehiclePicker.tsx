import type { InputHTMLAttributes } from "react";
import { Chevron } from "../../components/ui/Chevron";
import { TextInput } from "../../components/ui/TextInput";
import { cx } from "../../utils/cx";

interface VehiclePickerProps {
  id: string;
  label: string;
  options: string[];
  currentValue: string;
  open: boolean;
  align?: "left" | "right";
  inputProps: InputHTMLAttributes<HTMLInputElement>;
  onToggle: () => void;
  onSelect: (value: string) => void;
}

// Поле ввода с полным списком значений по стрелке независимо от текущего значения.
export function VehiclePicker({
  id,
  label,
  options,
  currentValue,
  open,
  align = "left",
  inputProps,
  onToggle,
  onSelect,
}: VehiclePickerProps) {
  const listId = `${id}Options`;

  return (
    <div className="relative">
      <TextInput
        id={id}
        placeholder={label}
        autoComplete="off"
        spellCheck={false}
        className="pr-9!"
        {...inputProps}
      />
      <button
        type="button"
        aria-label={`Выбрать ${label}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={onToggle}
        className="group absolute top-px right-px h-[42px] w-8 cursor-pointer rounded-r-[9px] border-l border-line-soft bg-field"
      >
        <Chevron className="right-3!" />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          className={cx(
            "absolute top-[calc(100%+5px)] z-[25] w-max max-w-[calc(100vw-28px)] min-w-full rounded-[10px] border border-line bg-panel p-1 shadow-[0_8px_22px_#0009]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {options.map((option) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={currentValue === option}
              onClick={() => onSelect(option)}
              className="block min-h-10 w-full cursor-pointer rounded-md bg-transparent p-2 text-left text-[13px] break-words text-fg hover:bg-field hover:text-accent focus-visible:bg-field focus-visible:text-accent aria-selected:bg-field aria-selected:text-accent"
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
