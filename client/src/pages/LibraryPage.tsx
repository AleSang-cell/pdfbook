import type { Book } from "@pdfbook/shared";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { AppHeader } from "../components/AppHeader";
import { DropOverlay } from "../features/upload/DropOverlay";
import { UploadDialog } from "../features/upload/UploadDialog";
import { UploadToast } from "../features/upload/UploadToast";
import { canStart, isAbortError } from "../features/upload/upload-flow";
import { useFileDrop } from "../features/upload/use-file-drop";
import { useUploadFlow } from "../features/upload/use-upload-flow";
import { ApiRequestError } from "../lib/api";
import { listBooks } from "../lib/books-api";
import button from "../styles/button.module.css";
import styles from "./LibraryPage.module.css";

export function LibraryPage() {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Si el access token venció, apiFetch lo renueva y reintenta; si no se puede, manda al login
  useEffect(() => {
    const controller = new AbortController();
    listBooks({ signal: controller.signal }).then(setBooks, (error: unknown) => {
      if (isAbortError(error)) return;
      setLoadError(
        error instanceof ApiRequestError
          ? error.message
          : "No se pudo cargar tu biblioteca. Probá de nuevo",
      );
    });
    return () => controller.abort();
  }, [loadAttempt]);

  function reload() {
    setLoadError(null);
    setLoadAttempt((n) => n + 1);
  }

  // En la 2.5 la grilla va a usar esto para mostrar (y ordenar) el libro nuevo
  const onUploaded = useCallback((book: Book) => {
    setBooks((current) => [book, ...(current ?? [])]);
  }, []);

  const upload = useUploadFlow({ onUploaded });
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  function openPicker(event: MouseEvent<HTMLButtonElement>) {
    returnFocusRef.current = event.currentTarget;
    inputRef.current?.click();
  }

  const dragging = useFileDrop((files) => {
    const [file] = files;
    if (!file || !canStart(upload.state)) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    upload.start(
      file,
      files.length > 1
        ? `Los libros se suben de a uno por vez: se tomó solo «${file.name}».`
        : undefined,
    );
  });

  const hasBooks = books !== null && books.length > 0;

  return (
    <>
      <title>Biblioteca · PDFBOOK!</title>
      <AppHeader
        actions={
          hasBooks && (
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={openPicker}
            >
              Subir
            </button>
          )
        }
      />
      <main className={styles.main}>
        <h1 className="visually-hidden">Tu biblioteca</h1>

        {books === null && !loadError && (
          <p className={styles.status} role="status">
            Cargando tu biblioteca…
          </p>
        )}

        {loadError && (
          <div className={styles.status} role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              className={`${button.button} ${button.secondary}`}
              onClick={reload}
            >
              Reintentar
            </button>
          </div>
        )}

        {books !== null && books.length === 0 && (
          <section className={styles.empty} aria-labelledby="empty-title">
            <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
              <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
            </svg>
            <h2 id="empty-title" className={styles.title}>
              Subí tu primer libro
            </h2>
            <p className={styles.text}>
              Cuando subas un PDF lo vas a ver acá, con su portada y tu progreso de lectura. También
              podés arrastrarlo a esta página.
            </p>
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={openPicker}
            >
              Subir
            </button>
          </section>
        )}

        {/* PROVISORIO (2.4): lista simple para probar la subida. En la 2.5 la reemplaza la grilla */}
        {hasBooks && (
          <section className={styles.provisional} aria-labelledby="books-title">
            <h2 id="books-title" className={styles.title}>
              Tus libros
            </h2>
            <ul className={styles.list}>
              {books.map((book) => (
                <li key={book.id}>
                  {book.title}
                  {book.author && <span className={styles.author}> · {book.author}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <UploadDialog flow={upload} inputRef={inputRef} returnFocusRef={returnFocusRef} />
      <DropOverlay visible={dragging && canStart(upload.state)} />
      <UploadToast state={upload.state} onDismiss={upload.dismiss} />
    </>
  );
}
