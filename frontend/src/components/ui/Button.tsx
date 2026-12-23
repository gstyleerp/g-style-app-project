import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../utils/cx";
import { Loader } from "./Loader";

export type ButtonVariant = "primary" | "secondary" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
}

const variants: Record<ButtonVariant, string> = {
  primary: "border-accent-edge bg-accent-strong text-[#11161d]",
  secondary: "border-surface-line bg-[#141d2a] text-[#e5ebf4]",
  danger: "border-danger bg-[#c42b26] text-white active:bg-[#a62320]",
};

export function Button({
  variant = "secondary",
  className,
  type = "button",
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "h-12 cursor-pointer rounded-[11px] border font-normal",
        variants[variant],
        loading && "flex items-center justify-center disabled:cursor-wait",
        className,
      )}
      {...props}
    >
      {loading ? <Loader variant="button" /> : children}
    </button>
  );
}
