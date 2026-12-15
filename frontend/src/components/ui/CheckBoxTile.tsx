import type { InputHTMLAttributes, Ref } from "react";

interface CheckBoxTileProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  ref?: Ref<HTMLInputElement>;
}

export function CheckBoxTile(props: CheckBoxTileProps) {
  return (
    <label className="relative m-0 flex size-7 cursor-pointer items-center justify-center rounded-[7px] border border-[#52627a] bg-field has-[:checked]:border-[#efaa00] has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-2">
      <input
        type="checkbox"
        className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
        {...props}
      />
      <span className="pointer-events-none invisible h-[15px] w-[9px] border-r-[2.5px] border-b-[2.5px] border-[#121212] [transform:rotate(45deg)_translate(-1px,-2px)] peer-checked:visible" />
    </label>
  );
}
