import { useHello } from "./useHello";

export function HelloCard() {
  const state = useHello();

  return (
    <section
      aria-live="polite"
      className="w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-500">
        Ответ Apps Script
      </h2>
      {state.status === "loading" && (
        <p className="text-slate-500">Загрузка…</p>
      )}
      {state.status === "error" && (
        <p className="text-red-600">Ошибка: {state.message}</p>
      )}
      {state.status === "success" && (
        <>
          <p className="text-lg font-semibold text-emerald-600">
            {state.data.message}
          </p>
          <p className="mt-1 text-xs text-slate-400">{state.data.timestamp}</p>
        </>
      )}
    </section>
  );
}
