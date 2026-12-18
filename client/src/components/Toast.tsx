import { useEffect } from "react";
import styles from "./Toast.module.css";

const VISIBLE_MS = 6000;

export type ToastMessage = {
  /** Distinto para cada aviso: así el mismo texto dos veces reinicia el tiempo */
  id: number;
  text: string;
};

type ToastProps = {
  message: ToastMessage | null;
  onDismiss: () => void;
};

/**
 * Aviso breve abajo de la pantalla ("Cambios guardados", "«X» se borró"). La región
 * aria-live está siempre en el DOM, así los lectores de pantalla anuncian cada cambio.
 */
export function Toast({ message, onDismiss }: ToastProps) {
  const id = message?.id;

  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [id, onDismiss]);

  return (
    <div role="status" aria-live="polite" className={styles.region}>
      {message && (
        <p key={message.id} className={styles.toast}>
          {message.text}
        </p>
      )}
    </div>
  );
}
