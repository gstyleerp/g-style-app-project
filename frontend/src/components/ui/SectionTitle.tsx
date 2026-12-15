import type { ReactNode } from "react";
import { cx } from "../../utils/cx";
import { IconBox } from "./IconBox";

interface SectionTitleProps {
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  compact?: boolean;
}

export function SectionTitle({
  icon,
  children,
  className,
  compact = false,
}: SectionTitleProps) {
  return (
    <h2
      className={cx(
        "flex min-h-[30px] items-center gap-2.5 text-[17px] leading-[1.35] font-normal",
        compact ? "m-0 min-w-0" : "mb-3.5",
        className,
      )}
    >
      <IconBox className="size-[26px] text-accent">{icon}</IconBox>
      {children}
    </h2>
  );
}
