import { cardSurface } from "../../components/ui/Card";
import type { HistoryRecord } from "../../types/domain";
import { formatNumber, materialCountText } from "../../utils/format";

interface HistoryRecordCardProps {
  record: HistoryRecord;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <p className="m-0 [overflow-wrap:anywhere]">
      <strong className="font-semibold">{label}: </strong>
      {value}
    </p>
  );
}

const toIsoDateTime = (date: string, time: string) =>
  `${date.split(".").reverse().join("-")}T${time}`;

export function HistoryRecordCard({ record }: HistoryRecordCardProps) {
  const isAdvance = record.kind === "advance";
  const count = record.materialCount;
  const countText = count ? ` ${materialCountText(count)}` : "";

  const title = isAdvance
    ? `Аванс: ${formatNumber(record.amount)}${countText}`
    : [record.model, record.plate ? `Гос № ${record.plate}` : ""]
        .filter(Boolean)
        .join(" · ");

  return (
    <article
      className={`${cardSurface} grid min-w-0 gap-2 p-3.5 text-[13px] leading-[1.45] narrow:gap-1.5 narrow:p-[11px]`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2.5 narrow:gap-1.5">
        <h2 className="m-0 min-w-0 text-[13px] leading-[1.45] font-semibold text-accent [overflow-wrap:anywhere] narrow:text-xs">
          {title}
          {!isAdvance && record.vin && (
            <span className="block">VIN Cod {record.vin}</span>
          )}
        </h2>
        <time
          dateTime={toIsoDateTime(record.date, record.time)}
          className="text-right text-xs whitespace-nowrap text-fg tabular-nums narrow:text-[11px]"
        >
          {record.date} {record.time}
        </time>
      </div>
      <p className="m-0 [overflow-wrap:anywhere]">
        {record.employees.join(" / ")}
      </p>
      {!isAdvance && (
        <>
          <Detail label="Работа" value={`${record.workName}${countText}`} />
          <Detail
            label="Стоимость"
            value={`${formatNumber(record.amount)}${
              record.hasKosyak
                ? ` (Косяк: ${formatNumber(record.kosyakAmount)})`
                : ""
            }`}
          />
        </>
      )}
    </article>
  );
}
