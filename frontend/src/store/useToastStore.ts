import { create } from "zustand";

const HIDE_DELAY_MS = 2200;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

interface ToastState {
  message: string;
  visible: boolean;
  notify: (message: string) => void;
}

export const useToastStore = create<ToastState>()((set) => ({
  message: "",
  visible: false,
  notify: (message) => {
    clearTimeout(hideTimer);
    set({ message, visible: true });
    hideTimer = setTimeout(() => set({ visible: false }), HIDE_DELAY_MS);
  },
}));
