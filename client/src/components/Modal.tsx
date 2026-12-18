import { useEffect, useRef, type ReactNode } from "react";
import dialog from "../styles/dialog.module.css";

type ModalProps = {
  labelledBy: string;
  /** Esc. Quien lo usa decide si cierra (ej. no mientras se guarda) */
  onClose: () => void;
  size?: "normal" | "small";
  children: ReactNode;
};

/**
 * <dialog> modal que se abre al montarse y se cierra al desmontarse. showModal atrapa el foco
 * y deja inerte el resto de la página. Al abrir, enfoca el elemento con data-autofocus (si no
 * hay, el navegador elige). Devolver el foco al cerrar le toca a quien lo abrió.
 */
export function Modal({ labelledBy, onClose, size = "normal", children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!element.open) element.showModal();
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${dialog.dialog} ${size === "small" ? dialog.small : ""}`}
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        // Chrome no deja cancelar el evento cancel si se aprieta Esc dos veces seguidas
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      onCancel={(event) => {
        // Evita el cierre nativo: el estado de React decide
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
