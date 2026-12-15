import type { InputHTMLAttributes, Ref } from "react";
import { cx } from "../../utils/cx";

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
}

export function TextInput({ className, ...props }: TextInputProps) {
  return (
    <input
      className={cx(
        "h-11 w-full max-w-full min-w-0 appearance-none rounded-[10px] border border-field-line bg-field pr-3.5 pl-3 text-sm/[normal] text-[#e8edf5] outline-none",
        "placeholder:text-muted placeholder:opacity-100",
        "focus:border-[#5b6f8e] focus:shadow-[0_0_0_3px_rgba(91,111,142,.16)]",
        "disabled:cursor-not-allowed disabled:border-[#263345] disabled:bg-[#111925] disabled:text-[#9aa7ba] disabled:opacity-48",
        "read-only:cursor-default read-only:border-[#6b5720] read-only:bg-calc-bg read-only:text-center read-only:font-medium read-only:text-calc-text read-only:opacity-100 read-only:shadow-[inset_0_1px_0_rgba(255,210,90,.08)]",
        className,
      )}
      {...props}
    />
  );
}
