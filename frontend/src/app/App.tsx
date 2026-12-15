import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "../components/layout/AppLayout";
import { AdvancePage } from "../features/advance/AdvancePage";
import { HistoryPage } from "../features/history/HistoryPage";
import { WorksPage } from "../features/works/WorksPage";

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/works" replace />} />
          <Route path="works" element={<WorksPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="advance" element={<AdvancePage />} />
          <Route path="*" element={<Navigate to="/works" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
