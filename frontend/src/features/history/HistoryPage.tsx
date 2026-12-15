import { useMemo } from "react";
import { useHistoryStore } from "../../store/useHistoryStore";
import type { HistoryRecord } from "../../types/domain";
import { HistoryRecordCard } from "./HistoryRecordCard";

const sortKey = (record: HistoryRecord) =>
  `${record.date.split(".").reverse().join("")} ${record.time}`;

export function HistoryPage() {
  const records = useHistoryStore((state) => state.records);
  const sorted = useMemo(
    () => [...records].sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    [records],
  );

  return (
    <section aria-label="История работ и авансов">
      <div className="grid gap-3.5 pt-1.5">
        {sorted.map((record) => (
          <HistoryRecordCard key={record.id} record={record} />
        ))}
      </div>
    </section>
  );
}
