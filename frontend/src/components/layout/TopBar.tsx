import logo from "../../assets/images/logo.png";
import { LogoutIcon } from "../../assets/icons";
import { useSessionStore } from "../../store/useSessionStore";
import { IconBox } from "../ui/IconBox";

export function TopBar() {
  const user = useSessionStore((state) => state.user);

  return (
    <header className="mb-3.5 flex min-h-[50px] items-center justify-between gap-3 border-b border-accent px-0.5 pt-0.5 pb-2.5">
      <div className="flex items-center gap-2">
        <img
          src={logo}
          alt="G-STYLE MD"
          className="h-[29px] w-[122px] object-contain narrow:w-[105px]"
        />
      </div>
      <div className="flex max-w-[55%] items-center gap-2 overflow-hidden rounded-[13px] border border-[#1c2736] bg-[#121a26] px-2.5 py-2 text-[13px] font-normal whitespace-nowrap shadow-card narrow:px-2 narrow:py-[7px] narrow:text-xs">
        <span className="overflow-hidden text-ellipsis">
          {user.firstName} {user.lastName}
        </span>
        <button
          type="button"
          aria-label="Выйти"
          className="flex flex-none cursor-pointer text-[#a7b3c5]"
        >
          <IconBox className="size-5">
            <LogoutIcon />
          </IconBox>
        </button>
      </div>
    </header>
  );
}
