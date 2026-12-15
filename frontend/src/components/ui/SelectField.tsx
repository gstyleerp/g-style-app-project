import type { Ref, SelectHTMLAttributes } from "react";
import { cx } from "../../utils/cx";
import { Chevron } from "./Chevron";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  ref?: Ref<HTMLSelectElement>;
  chevronClassName?: string;
}

export function SelectField({
  className,
  chevronClassName,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <div className="relative">
      <select
        className={cx(
          "h-11 w-full max-w-full min-w-0 appearance-none rounded-[10px] border border-field-line bg-field pr-[26px] pl-3 text-[14px] text-[#b9c4d4] outline-none",
          "focus:border-[#5b6f8e] focus:shadow-[0_0_0_3px_rgba(91,111,142,.16)]",
          "disabled:cursor-not-allowed disabled:opacity-[.48]",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <Chevron className={chevronClassName} />
    </div>
  );
}
