import logo from "../../assets/images/logo.png";

export function AppLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <img
        src={logo}
        alt="G-STYLE MD"
        className={compact ? "h-7.25 w-30.5 object-contain narrow:w-26.25" : "w-44"}
      />
      <span className="text-[11px] leading-none whitespace-nowrap text-muted tabular-nums">
        {__APP_VERSION__}
      </span>
    </div>
  );
}
