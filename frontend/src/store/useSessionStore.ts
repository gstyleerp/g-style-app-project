import { create } from "zustand";

export interface SessionUser {
  firstName: string;
  lastName: string;
}

interface SessionState {
  user: SessionUser;
}

// Пользователь пока задан статически; будет заменён данными авторизации.
export const useSessionStore = create<SessionState>()(() => ({
  user: { firstName: "Олег", lastName: "Петренко" },
}));
