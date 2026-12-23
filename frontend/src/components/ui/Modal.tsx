import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";

interface ModalAction {
  label: string;
  variant: ButtonVariant;
  onClick: () => void;
}

interface ModalProps {
  title: string;
  children: ReactNode;
  actions: [ModalAction] | [ModalAction, ModalAction];
  onClose: () => void;
}

export function Modal({ title, children, actions, onClose }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const contentId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={contentId}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-surface p-0 text-fg backdrop:bg-black/70"
    >
      <div className="rounded-2xl border border-surface-line p-5 narrow:p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            className="-my-2 -mr-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted active:text-fg"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div id={contentId} className="mt-3 text-sm leading-5 text-muted">
          {children}
        </div>
        <div className="mt-5 flex gap-3">
          {actions.map(({ label, variant, onClick }) => (
            <Button key={label} variant={variant} onClick={onClick} className="flex-1">
              {label}
            </Button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
