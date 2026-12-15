import { useHistoryStore } from "../../store/useHistoryStore";
import { formatNumber } from "../../utils/format";

export function MonthlySummary() {
  const monthlyTotal = useHistoryStore((state) => state.monthlyTotal);

  return (
    <div className="mb-3.5 rounded-[14px] border border-surface-line bg-surface px-3 py-2.75 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] leading-tight text-[#c6d0de]">
          Мои работы за текущий месяц:
        </div>
        <output className="min-w-28 rounded-[9px] border border-calc-border bg-calc-bg px-2.25 py-1.75 text-center text-[17px] font-normal whitespace-nowrap text-calc-text narrow:min-w-25 narrow:text-[15px]">
          {formatNumber(monthlyTotal)} MDL
        </output>
      </div>
    </div>
  );
}
