import logo from "../../assets/images/logo.png";
import { cx } from "../../utils/cx";

interface LoaderProps {
  variant?: "fullscreen" | "inline" | "button";
  label?: string;
}

export function Loader({ variant = "inline", label = "Загрузка" }: LoaderProps) {
  const fullscreen = variant === "fullscreen";
  return (
    <span
      role="status"
      className={cx(
        "inline-flex items-center justify-center",
        fullscreen ? "app-shell min-h-dvh w-full flex-col gap-5" : "gap-2",
      )}
    >
      {fullscreen && <img src={logo} alt="G-STYLE MD" className="mb-3 w-44" />}
      <span
        aria-hidden="true"
        className={cx(
          "animate-spin rounded-full border-solid border-t-transparent motion-reduce:animate-none",
          fullscreen ? "size-9 border-3" : "size-5 border-2",
          variant !== "button" && "text-accent",
        )}
      />
      <span className={variant === "button" ? "sr-only" : "text-sm text-muted"}>
        {label}
      </span>
    </span>
  );
}
