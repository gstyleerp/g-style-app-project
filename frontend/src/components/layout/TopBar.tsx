import logo from "../../assets/images/logo.png";
import { LogoutIcon } from "../../assets/icons";
import { useSessionStore } from "../../store/useSessionStore";
import { IconBox } from "../ui/IconBox";

export function TopBar() {
  const user = useSessionStore((state) => state.user);
  const logout = useSessionStore((state) => state.logout);

  return (
    <header className="mb-3.5 flex min-h-12.5 items-center justify-between gap-3 border-b border-accent px-0.5 pt-0.5 pb-2.5">
      <div className="flex items-center gap-2">
        <img
          src={logo}
          alt="G-STYLE MD"
          className="h-7.25 w-30.5 object-contain narrow:w-26.25"
        />
      </div>
      <div className="flex max-w-[55%] items-center gap-2 overflow-hidden rounded-[13px] border border-[#1c2736] bg-[#121a26] px-2.5 py-2 text-[13px] font-normal whitespace-nowrap shadow-card narrow:px-2 narrow:py-1.75 narrow:text-xs">
        <span className="overflow-hidden text-ellipsis">
          {user?.employee}
        </span>
        <button
          type="button"
          aria-label="Выйти"
          onClick={logout}
          className="-m-2 flex flex-none cursor-pointer p-2 text-[#a7b3c5] active:text-accent"
        >
          <IconBox className="size-5">
            <LogoutIcon />
          </IconBox>
        </button>
      </div>
    </header>
  );
}
