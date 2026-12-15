import { useToastStore } from "../../store/useToastStore";
import { cx } from "../../utils/cx";

export function Toast() {
  const { message, visible } = useToastStore();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        "pointer-events-none fixed bottom-[calc(60px+env(safe-area-inset-bottom))] left-1/2 z-30 w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-[10px] border border-[#40516a] bg-[#162131] px-3.5 py-2.5 text-center text-[13px] text-[#eef3f9] transition-all duration-200 ease-[ease]",
        visible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
      )}
    >
      {message}
    </div>
  );
}
