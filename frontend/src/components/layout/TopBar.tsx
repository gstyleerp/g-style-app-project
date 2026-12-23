import logo from "../../assets/images/logo.png";
import { LogoutButton } from "../../features/auth/LogoutButton";
import { useSessionStore } from "../../store/useSessionStore";

export function TopBar() {
  const user = useSessionStore((state) => state.user);

  return (
    <header className="mb-3.5 flex min-h-12.5 items-center justify-between gap-3 border-b border-accent px-0.5 pt-0.5 pb-2.5">
      <div className="flex items-center gap-2">
        <img
          src={logo}
          alt="G-STYLE MD"
          className="h-7.25 w-30.5 object-contain narrow:w-26.25"
        />
      </div>
      <LogoutButton employee={user?.employee} />
    </header>
  );
}
