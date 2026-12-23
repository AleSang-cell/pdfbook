import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  /** Mientras es `true`, no se cierra con Esc. */
  isBusy: boolean;
  isWide?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** Está abierto mientras está montado. */
export function Dialog({ title, isBusy, isWide = false, onClose, children }: DialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  // En un layout effect, para cerrarlo antes de que salga del DOM: así el foco vuelve a su lugar.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={isWide ? 'dialog wide' : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      onClose={(event) => {
        // StrictMode lo cierra y lo reabre al montarlo: ese aviso llega con el diálogo abierto.
        if (!event.currentTarget.open) onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
