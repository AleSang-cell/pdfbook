import { Link } from "react-router";
import button from "../styles/button.module.css";
import styles from "./NotFoundPage.module.css";

export function NotFoundPage() {
  return (
    <main className={styles.page}>
      <title>Página no encontrada · PDFBOOK!</title>
      <p className={styles.code}>404</p>
      <h1 className={styles.title}>No encontramos esta página</h1>
      <p className={styles.text}>Puede que el enlace esté mal o que la página ya no exista.</p>
      <Link to="/" className={`${button.button} ${button.secondary}`}>
        Volver al inicio
      </Link>
    </main>
  );
}
