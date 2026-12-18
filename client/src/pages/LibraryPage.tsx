import type { PublicUser } from "@pdfbook/shared";
import { useEffect } from "react";
import { AppHeader } from "../components/AppHeader";
import { apiFetch } from "../lib/api";
import button from "../styles/button.module.css";
import styles from "./LibraryPage.module.css";

export function LibraryPage() {
  // Confirma la sesión con el server al entrar. Si el access token venció, apiFetch lo renueva
  // y reintenta; si no se puede, manda al login. En la etapa 2 lo reemplaza GET /books.
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<PublicUser>("/auth/me", { signal: controller.signal }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <>
      <title>Biblioteca · PDFBOOK!</title>
      <AppHeader />
      <main className={styles.main}>
        <h1 className="visually-hidden">Tu biblioteca</h1>
        <section className={styles.empty} aria-labelledby="empty-title">
          <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
            <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
          </svg>
          <h2 id="empty-title" className={styles.title}>
            Subí tu primer libro
          </h2>
          <p className={styles.text}>
            Cuando subas un PDF lo vas a ver acá, con su portada y tu progreso de lectura.
          </p>
          <button
            type="button"
            className={`${button.button} ${button.primary}`}
            disabled
            aria-describedby="upload-soon"
          >
            Subir
          </button>
          <p id="upload-soon" className={styles.soon}>
            Muy pronto vas a poder subir libros.
          </p>
        </section>
      </main>
    </>
  );
}
