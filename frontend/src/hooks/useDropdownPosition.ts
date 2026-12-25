import { useLayoutEffect, type RefObject } from "react";

// Учитываем высоту экранной клавиатуры и нижней навигации.
export function useDropdownPosition(
  open: boolean,
  active: number,
  query: string | null,
  input: RefObject<HTMLInputElement | null>,
  list: RefObject<HTMLDivElement | null>,
) {
  useLayoutEffect(() => {
    const menu = list.current;
    const field = input.current;
    if (!open || !menu || !field) return;
    const viewport = window.visualViewport;
    const position = () => {
      const rect = field.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const above = rect.top - top - 10;
      const below = top + (viewport?.height ?? window.innerHeight) - rect.bottom - 56;
      const flip = below < 220 && above > below;
      menu.style.top = flip ? "auto" : "calc(100% + 5px)";
      menu.style.bottom = flip ? "calc(100% + 5px)" : "auto";
      menu.style.maxHeight = Math.max(50, Math.min(240, flip ? above : below)) + "px";
    };
    position();
    window.addEventListener("scroll", position);
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      window.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [open, input, list]);

  useLayoutEffect(() => {
    if (!open || !list.current) return;
    const menu = list.current;
    const row = menu.children[active] as HTMLElement | undefined;
    if (!row) menu.scrollTop = 0;
    else if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
    }
  }, [active, open, query, list]);
}
