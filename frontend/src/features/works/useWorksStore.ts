import { create } from "zustand";

interface WorksState {
  previousPartners: string[];
  setPreviousPartners: (partners: string[]) => void;
}

// Напарники последней сохранённой работы подставляются в новую форму.
export const useWorksStore = create<WorksState>()((set) => ({
  previousPartners: [],
  setPreviousPartners: (previousPartners) => set({ previousPartners }),
}));
