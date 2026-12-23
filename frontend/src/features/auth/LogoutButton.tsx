import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { useSessionStore } from "../../store/useSessionStore";

export function LogoutButton({ employee }: { employee?: string }) {
  const logout = useSessionStore((state) => state.logout);
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  const close = () => setOpen(false);

  return (
    <>
      {employee === undefined ? (
        <Button aria-haspopup="dialog" onClick={show}>Выйти</Button>
      ) : (
        <button
          type="button"
          aria-label={`Выйти из аккаунта: ${employee}`}
          aria-haspopup="dialog"
          onClick={show}
          className="flex max-w-[55%] cursor-pointer items-center gap-2 rounded-[13px] border border-[#1c2736] bg-[#121a26] px-2.5 py-2 text-[13px] font-normal shadow-card active:border-accent active:bg-field narrow:px-2 narrow:py-1.75 narrow:text-xs"
        >
          <span className="truncate">{employee}</span>
          <LogOut aria-hidden="true" size={20} strokeWidth={1.75} className="shrink-0 text-muted" />
        </button>
      )}
      {open && (
        <Modal
          title="Выйти из аккаунта?"
          onClose={close}
          actions={[
            { label: "Отмена", variant: "secondary", onClick: close },
            { label: "Выйти", variant: "danger", onClick: logout },
          ]}
        >
          Для повторного входа потребуется ключ доступа.
        </Modal>
      )}
    </>
  );
}
