import type { Ref, TextareaHTMLAttributes } from "react";
import { cx } from "../../utils/cx";

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({ className, ...props }: TextAreaProps) {
  return (
    <textarea
      rows={1}
      className={cx(
        "min-h-11 w-full max-w-full min-w-0 resize-y rounded-[10px] border border-field-line bg-field px-3 py-[11px] text-[14px] leading-[normal] text-fg outline-none",
        "placeholder:text-muted placeholder:opacity-100",
        "focus:border-[#5b6f8e] focus:shadow-[0_0_0_3px_rgba(91,111,142,.16)]",
        className,
      )}
      {...props}
    />
  );
}
