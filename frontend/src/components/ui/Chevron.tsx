import { cx } from "../../utils/cx";

interface ChevronProps {
  className?: string;
}

// Стрелка выпадающего списка; раскрытое состояние задаётся через aria-expanded родителя (group).
export function Chevron({ className }: ChevronProps) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute top-1/2 right-[11px] size-2 -translate-y-[65%] rotate-45 border-r-[1.7px] border-b-[1.7px] border-[#94a3b8] group-aria-expanded:-translate-y-1/4 group-aria-expanded:rotate-[225deg]",
        className,
      )}
    />
  );
}
