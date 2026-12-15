import type { ReactNode } from "react";
import { cx } from "../../utils/cx";

interface IconBoxProps {
  className?: string;
  children: ReactNode;
}

// Обёртка фиксированного размера: вложенный svg всегда заполняет её целиком.
export function IconBox({ className, children }: IconBoxProps) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex flex-none items-center justify-center [&>svg]:block [&>svg]:h-full [&>svg]:w-full [&>svg]:flex-none",
        className,
      )}
    >
      {children}
    </span>
  );
}
