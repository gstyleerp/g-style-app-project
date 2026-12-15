import { create } from "zustand";
import { initialHistory, initialMonthlyTotal } from "../mocks/referenceData";
import type { HistoryRecord } from "../types/domain";

interface HistoryState {
  records: HistoryRecord[];
  monthlyTotal: number;
  addWork: (record: HistoryRecord) => void;
  addAdvance: (record: HistoryRecord) => void;
}

export const useHistoryStore = create<HistoryState>()((set) => ({
  records: initialHistory,
  monthlyTotal: initialMonthlyTotal,
  addWork: (record) =>
    set((state) => ({
      records: [...state.records, record],
      monthlyTotal: state.monthlyTotal + record.amount,
    })),
  // Аванс в итог за месяц не входит.
  addAdvance: (record) =>
    set((state) => ({ records: [...state.records, record] })),
}));
