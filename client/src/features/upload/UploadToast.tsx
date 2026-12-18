import { useEffect } from "react";
import type { UploadState } from "./upload-flow";
import styles from "./upload.module.css";

const VISIBLE_MS = 6000;

type UploadToastProps = {
  state: UploadState;
  onDismiss: () => void;
};

/** Aviso de "se agregó a tu biblioteca". La región aria-live está siempre en el DOM */
export function UploadToast({ state, onDismiss }: UploadToastProps) {
  const done = state.status === "done";

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [done, onDismiss]);

  return (
    <div role="status" aria-live="polite" className={styles.toastRegion}>
      {state.status === "done" && (
        <p className={styles.toast}>«{state.book.title}» se agregó a tu biblioteca</p>
      )}
    </div>
  );
}
