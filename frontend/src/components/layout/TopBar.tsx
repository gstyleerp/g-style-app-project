import { AppLogo } from "../ui/AppLogo";
import { LogoutButton } from "../../features/auth/LogoutButton";
import { useSessionStore } from "../../store/useSessionStore";

export function TopBar() {
  const user = useSessionStore((state) => state.user);

  return (
    <header className="mb-3.5 flex min-h-12.5 items-center justify-between gap-3 border-b border-accent px-0.5 pt-0.5 pb-2.5">
      <AppLogo compact />
      <LogoutButton employee={user?.employee} />
    </header>
  );
}
