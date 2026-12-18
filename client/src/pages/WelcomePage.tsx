import { Link } from "react-router";
import button from "../styles/button.module.css";
import styles from "./WelcomePage.module.css";

export function WelcomePage() {
  return (
    <main className={styles.page}>
      <title>PDFBOOK!</title>
      <p className={styles.brand}>PDFBOOK!</p>
      <h1 className={styles.title}>Leé y estudiá tus PDFs, sin distracciones</h1>
      <p className={styles.subtitle}>
        Tu biblioteca personal para subrayar, tomar notas y retomar cada libro donde lo dejaste.
      </p>
      <div className={styles.actions}>
        <Link to="/register" className={`${button.button} ${button.primary}`}>
          Crear cuenta
        </Link>
        <Link to="/login" className={`${button.button} ${button.secondary}`}>
          Entrar
        </Link>
      </div>
    </main>
  );
}
