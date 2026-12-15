import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { BottomNav } from "./BottomNav";
import { Toast } from "./Toast";
import { TopBar } from "./TopBar";

export function AppLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <div className="app-shell relative min-h-dvh w-[min(100%,440px)] border-x border-[#111827] px-[9px] pt-2.5 pb-[calc(60px+env(safe-area-inset-bottom))] narrow:px-1.5">
        <TopBar />
        <main>
          <Outlet />
        </main>
        <BottomNav />
      </div>
      <Toast />
    </>
  );
}
