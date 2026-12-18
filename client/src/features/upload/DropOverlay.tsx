import styles from "./upload.module.css";

/**
 * Capa visual mientras se arrastra un archivo. No recibe eventos (pointer-events: none) ni
 * foco, y se oculta a los lectores de pantalla: arrastrar es solo con el mouse y los botones
 * "Subir" siguen disponibles con el teclado.
 */
export function DropOverlay({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div className={styles.dropOverlay} aria-hidden="true">
      <p className={styles.dropMessage}>Soltá el PDF para subirlo</p>
    </div>
  );
}
