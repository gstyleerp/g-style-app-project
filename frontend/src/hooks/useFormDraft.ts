import { useEffect } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { create } from "zustand";

type DraftKey = "works" | "advance";

interface DraftState {
  drafts: Partial<Record<DraftKey, unknown>>;
  saveDraft: (key: DraftKey, values: unknown) => void;
}

const useDraftStore = create<DraftState>()((set) => ({
  drafts: {},
  saveDraft: (key, values) =>
    set((state) => ({ drafts: { ...state.drafts, [key]: values } })),
}));

export function readDraft<T>(key: DraftKey, fallback: T): T {
  return (useDraftStore.getState().drafts[key] as T | undefined) ?? fallback;
}

export function clearDrafts() {
  useDraftStore.setState({ drafts: {} });
}

// В макете экраны только скрываются, поэтому введённые данные переживают смену вкладки.
export function useSaveDraftOnUnmount<T extends FieldValues>(
  key: DraftKey,
  { getValues }: Pick<UseFormReturn<T>, "getValues">,
) {
  useEffect(
    () => () => useDraftStore.getState().saveDraft(key, getValues()),
    [key, getValues],
  );
}
