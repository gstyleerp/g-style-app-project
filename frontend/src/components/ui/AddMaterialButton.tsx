import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export function AddMaterialButton({
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx(
        "h-11 w-full cursor-pointer rounded-[10px] border border-dashed border-[#4b5d76] bg-transparent font-normal text-[#d8e2ef]",
        className,
      )}
      {...props}
    >
      <span className="mr-[5px] align-[-2px] text-[19px]">＋</span>
      Добавить материал
    </button>
  );
}
