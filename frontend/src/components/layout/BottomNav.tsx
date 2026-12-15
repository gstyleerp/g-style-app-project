import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { AdvanceIcon, HistoryIcon, ToolsIcon } from "../../assets/icons";
import { cx } from "../../utils/cx";
import { IconBox } from "../ui/IconBox";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Цвет иконки в неактивном состоянии (у «Работ» она жёлтая). */
  idleIconClass?: string;
}

const items: NavItem[] = [
  { to: "/works", label: "РАБОТЫ", icon: <ToolsIcon />, idleIconClass: "text-accent" },
  { to: "/history", label: "ИСТОРИЯ", icon: <HistoryIcon /> },
  { to: "/advance", label: "АВАНС", icon: <AdvanceIcon /> },
];

const itemBase =
  "flex h-9 min-h-[33px] min-w-0 items-center justify-center gap-1.5 rounded-[9px] border px-1 text-[13px] leading-none font-semibold tracking-[.01em] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent-2 narrow:px-0.5";
const itemIdle = "border-[#324153] bg-[#141c28] text-[#c9d4e2]";
const itemActive =
  "border-accent-edge bg-accent-strong text-[#11161d] shadow-[inset_0_1px_0_rgba(255,255,255,.18)]";

export function BottomNav() {
  return (
    <nav
      aria-label="Модули приложения"
      className="fixed bottom-0 left-1/2 z-20 grid h-[calc(46px+env(safe-area-inset-bottom))] w-[min(100%,440px)] -translate-x-1/2 grid-cols-3 gap-[5px] border-t border-line-soft bg-[rgba(11,17,26,.97)] px-2 pt-[5px] pb-[calc(5px+env(safe-area-inset-bottom))] backdrop-blur-[14px] narrow:gap-[3px] narrow:px-1"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cx(itemBase, isActive ? itemActive : itemIdle)
          }
        >
          {({ isActive }) => (
            <>
              <IconBox
                className={cx(
                  "size-5 narrow:size-[17px]",
                  !isActive && item.idleIconClass,
                )}
              >
                {item.icon}
              </IconBox>
              {item.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
