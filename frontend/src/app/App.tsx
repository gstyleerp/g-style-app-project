import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "../components/layout/AppLayout";
import { Button } from "../components/ui/Button";
import { Loader } from "../components/ui/Loader";
import { AdvancePage } from "../features/advance/AdvancePage";
import { AuthPage } from "../features/auth/AuthPage";
import { LogoutButton } from "../features/auth/LogoutButton";
import { HistoryPage } from "../features/history/HistoryPage";
import { WorksPage } from "../features/works/WorksPage";
import { useSessionStore } from "../store/useSessionStore";

export function App() {
  const { status, error, retry } = useSessionStore();
  if (status === "loading") {
    return <Loader variant="fullscreen" label="Загрузка справочников" />;
  }
  if (status === "error") {
    return (
      <main className="app-shell flex w-[min(100%,440px)] flex-col justify-center gap-3 px-5 text-center">
        <p role="alert" className="mb-2 text-sm">{error}</p>
        <Button variant="primary" onClick={retry}>Повторить</Button>
        <LogoutButton />
      </main>
    );
  }

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      {status === "authenticated" ? (
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="works" element={<WorksPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="advance" element={<AdvancePage />} />
            <Route path="*" element={<Navigate to="/works" replace />} />
          </Route>
        </Routes>
      ) : (
        <Routes>
          <Route path="auth" element={<AuthPage />} />
          <Route path="*" element={<Navigate to="/auth" replace />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
