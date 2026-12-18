import { Link } from "react-router";
import { AppHeader } from "../components/AppHeader";
import button from "../styles/button.module.css";
import styles from "./ComingSoonPage.module.css";

type ComingSoonPageProps = {
  /** Para la pestaña del navegador */
  pageTitle: string;
  heading: string;
};

/**
 * PROVISORIO: /books/:id/read y /books/:id/notes existen para que la biblioteca enlace a
 * algún lado. Las reemplazan el lector (etapa 3) y la vista de Notas (etapa 5).
 */
export function ComingSoonPage({ pageTitle, heading }: ComingSoonPageProps) {
  return (
    <>
      <title>{`${pageTitle} · PDFBOOK!`}</title>
      <AppHeader />
      <main className={styles.page}>
        <h1 className={styles.title}>{heading}</h1>
        <p className={styles.text}>Todavía estamos trabajando en esta parte de PDFBOOK!.</p>
        <Link to="/library" className={`${button.button} ${button.secondary}`}>
          Volver a la biblioteca
        </Link>
      </main>
    </>
  );
}
