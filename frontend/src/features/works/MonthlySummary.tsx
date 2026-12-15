import { useHistoryStore } from "../../store/useHistoryStore";
import { formatNumber } from "../../utils/format";

export function MonthlySummary() {
  const monthlyTotal = useHistoryStore((state) => state.monthlyTotal);

  return (
    <div className="mb-3.5 rounded-[14px] border border-surface-line bg-surface px-3 py-[11px] shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] leading-[1.25] text-[#c6d0de]">
          Мои работы за текущий месяц:
        </div>
        <output className="min-w-28 rounded-[9px] border border-calc-border bg-calc-bg px-[9px] py-[7px] text-center text-[17px] font-normal whitespace-nowrap text-calc-text narrow:min-w-[100px] narrow:text-[15px]">
          {formatNumber(monthlyTotal)} MDL
        </output>
      </div>
    </div>
  );
}
