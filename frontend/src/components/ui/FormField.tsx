import type { ReactNode } from "react";
import { cx } from "../../utils/cx";
import { FieldError } from "./FieldError";

interface FormFieldProps {
  required?: boolean;
  label?: string;
  htmlFor?: string;
  error?: string;
  className?: string;
  /** Уменьшенная подпись (строки материалов). */
  compactLabel?: boolean;
  /** Убирает нижний отступ (поля внутри сеток). */
  flush?: boolean;
  children: ReactNode;
}

export function RequiredMark({ required }: { required: boolean }) {
  return required ? (
    <span aria-hidden="true" className="text-danger">
      {" "}
      *
    </span>
  ) : null;
}

export function FormField({
  required = false,
  label,
  htmlFor,
  error,
  className,
  compactLabel = false,
  flush = false,
  children,
}: FormFieldProps) {
  return (
    <div className={cx("min-w-0", flush ? "mb-0" : "mb-2.75 last:mb-0", className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className={cx(
            "mb-1.25 block font-normal text-[#dce4ef]",
            compactLabel ? "text-xs narrow:text-[11px]" : "text-[13px]",
          )}
        >
          {label}
          <RequiredMark required={required} />
        </label>
      )}
      {children}
      <FieldError message={error} id={htmlFor ? `${htmlFor}-error` : undefined} />
    </div>
  );
}
