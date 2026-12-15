import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export const cardSurface =
  "rounded-[14px] border border-surface-line bg-surface shadow-card";

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cx(
        cardSurface,
        "mb-3 p-3 narrow:p-2.5",
        className,
      )}
      {...props}
    />
  );
}
