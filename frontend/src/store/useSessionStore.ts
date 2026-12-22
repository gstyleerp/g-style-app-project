import { create } from "zustand";
import { authSchema } from "../features/auth/authSchema";
import { useWorksStore } from "../features/works/useWorksStore";
import { clearDrafts } from "../hooks/useFormDraft";
import { ApiRequestError } from "../services/api/client";
import { syncDirectories, type SyncData } from "../services/api/endpoints";
import {
  clearDirectories,
  readTimestamps,
  saveDirectories,
} from "../services/directoryCache";
import { useHistoryStore } from "./useHistoryStore";
import { useToastStore } from "./useToastStore";

const tokenKey = "g-style.accessToken";
const storageError = "Хранилище недоступно. Проверьте настройки браузера.";

interface SessionState {
  user: SyncData["user"] | null;
  status: "loading" | "guest" | "submitting" | "authenticated" | "error";
  error?: string;
  retry?: () => void;
  initialize: () => void;
  login: (token: string) => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

function takeLinkToken() {
  const url = new URL(window.location.href);
  const token = url.searchParams.get("accessToken");
  if (token !== null) {
    url.searchParams.delete("accessToken");
    window.history.replaceState(window.history.state, "", url);
  }
  return token;
}

function resetWorkspace() {
  clearDrafts();
  useWorksStore.setState(useWorksStore.getInitialState());
  useHistoryStore.setState(useHistoryStore.getInitialState());
  useToastStore.setState(useToastStore.getInitialState());
}

export const useSessionStore = create<SessionState>()((set, get) => {
  // При смене сессии в соседней вкладке запоздалый ответ уже неактуален.
  let generation = 0;

  function showGuest(error?: string) {
    generation++;
    set({ user: null, status: "guest", error, retry: undefined });
    clearDirectories().catch(() => {
      if (get().status === "guest") set({ error: "Не удалось очистить кеш справочников." });
    });
  }

  function signOut(error?: string) {
    try {
      localStorage.removeItem(tokenKey);
    } catch {
      return showGuest(storageError);
    }
    showGuest(error);
  }

  async function authenticate(token: string, startup: boolean) {
    const current = ++generation;
    set({
      user: null,
      status: startup ? "loading" : "submitting",
      error: undefined,
      retry: undefined,
    });

    function fail(error: string) {
      set({
        status: startup ? "error" : "guest",
        error,
        retry: startup ? () => authenticate(token, true) : undefined,
      });
    }

    try {
      const returning = localStorage.getItem(tokenKey) === token;
      const timestamps = returning ? await readTimestamps() : {};
      const { user, items } = await syncDirectories(token, timestamps);
      if (current !== generation) return;

      const partial = Object.values(items).some((item) => item.status === "error");
      // Не оставляем данные новой сессии на устройстве до полного первого входа.
      if (returning || !partial) {
        if (!returning) await clearDirectories();
        if (current !== generation) return;
        await saveDirectories(items);
        if (current !== generation) return;
      }
      if (partial) return fail("Не все справочники загрузились. Попробуйте ещё раз.");

      localStorage.setItem(tokenKey, token);
      // Учитываем и черновики, сохранённые при размонтировании прошлого экрана.
      resetWorkspace();
      set({ user, status: "authenticated" });
    } catch (error) {
      if (current !== generation) return;
      if (error instanceof DOMException) return fail(storageError);
      if (error instanceof ApiRequestError) {
        if (error.code === "UNAUTHORIZED") {
          return signOut("Нет доступа. Проверьте ключ.");
        }
        if (error.code === "NETWORK_ERROR") {
          return fail("Ошибка сети. Проверьте подключение и повторите попытку.");
        }
      }
      fail("Не удалось загрузить справочники. Попробуйте ещё раз.");
    }
  }

  return {
    user: null,
    status: "loading",
    initialize: () => {
      const linkToken = takeLinkToken();
      let accessToken: string | null;
      try {
        accessToken = localStorage.getItem(tokenKey) || linkToken;
      } catch {
        return showGuest(storageError);
      }
      // Закрытие страницы сразу после выхода могло прервать транзакцию очистки.
      if (!accessToken) return showGuest();
      const result = authSchema.safeParse({ accessToken });
      if (!result.success) {
        signOut(result.error.issues[0].message);
        return;
      }
      void authenticate(result.data.accessToken, true);
    },
    login: async (token) => {
      if (get().status === "guest") await authenticate(token, false);
    },
    logout: () => signOut(),
    clearError: () => {
      if (get().error) set({ error: undefined });
    },
  };
});

window.addEventListener("storage", (event) => {
  if (event.key === tokenKey || event.key === null) {
    useSessionStore.getState().initialize();
  }
});
