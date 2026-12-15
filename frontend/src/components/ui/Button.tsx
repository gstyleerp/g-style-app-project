import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../utils/cx";

type ButtonVariant = "primary" | "secondary";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const variants: Record<ButtonVariant, string> = {
  primary: "border-accent-edge bg-accent-strong text-[#11161d]",
  secondary: "border-surface-line bg-[#141d2a] text-[#e5ebf4]",
};

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        "h-12 cursor-pointer rounded-[11px] border font-normal",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
