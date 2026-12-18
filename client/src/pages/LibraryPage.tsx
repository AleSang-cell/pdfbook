import type { Book } from "@pdfbook/shared";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { AppHeader } from "../components/AppHeader";
import { Toast, type ToastMessage } from "../components/Toast";
import { DeleteBookDialog } from "../features/library/DeleteBookDialog";
import { EditBookDialog } from "../features/library/EditBookDialog";
import { LibraryGrid, LibrarySkeleton } from "../features/library/LibraryGrid";
import { matchesFilter } from "../features/library/library-state";
import {
  bookCardId,
  bookMenuButtonId,
  focusAfterRemoval,
  readTagFilter,
  TAG_PARAM,
  UPLOAD_BUTTON_ID,
  type FocusTarget,
} from "../features/library/library-view";
import { TagFilterBar } from "../features/library/TagFilterBar";
import { useLibrary } from "../features/library/use-library";
import { useTags } from "../features/tags/use-tags";
import { DropOverlay } from "../features/upload/DropOverlay";
import { UploadDialog } from "../features/upload/UploadDialog";
import { canStart, isDialogOpen } from "../features/upload/upload-flow";
import { useFileDrop } from "../features/upload/use-file-drop";
import { useUploadFlow } from "../features/upload/use-upload-flow";
import { evictCover } from "../lib/cover-cache";
import button from "../styles/button.module.css";
import styles from "./LibraryPage.module.css";

/**
 * A dónde mover el foco después del próximo render (cuando ya se cerró el diálogo o se
 * quitó la tarjeta). "reveal" espera además a que la lista con ese libro esté cargada.
 */
type PendingFocus =
  FocusTarget | { kind: "menu"; bookId: string } | { kind: "reveal"; bookId: string };

const HIGHLIGHT_MS = 2000;

function focusElement(target: Exclude<PendingFocus, { kind: "reveal" }>) {
  const id =
    target.kind === "upload"
      ? UPLOAD_BUTTON_ID
      : target.kind === "menu"
        ? bookMenuButtonId(target.bookId)
        : bookCardId(target.bookId);
  document.getElementById(id)?.focus();
}

/** Scroll hasta la tarjeta, foco y un resaltado breve (sin animación si se pidió menos movimiento) */
function revealCard(card: HTMLElement) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  card.focus({ preventScroll: true });
  // Un atributo y no una clase: React no lo pisa si la tarjeta se vuelve a renderizar
  card.setAttribute("data-highlight", "");
  window.setTimeout(() => card.removeAttribute("data-highlight"), HIGHLIGHT_MS);
}

export function LibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tags = useTags();
  const tagList = tags.state.status === "ready" ? tags.state.tags : null;
  const filter = readTagFilter(searchParams.get(TAG_PARAM), tagList);
  const library = useLibrary(filter.tagId);
  const { state } = library;
  const { add: addBook, update: updateBookInList, remove: removeBook } = library;

  // Un ?tag= que no es de ninguna etiqueta del usuario se saca de la URL
  useEffect(() => {
    if (!filter.clean) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(TAG_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [filter.clean, setSearchParams]);

  // Avisos (visibles y para lectores de pantalla)
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastIdRef = useRef(0);
  const announce = useCallback((text: string) => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, text });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const pendingFocusRef = useRef<PendingFocus | null>(null);
  const [editing, setEditing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);

  const onUploaded = useCallback(
    (book: Book) => {
      addBook(book);
      announce(`«${book.title}» se agregó a tu biblioteca`);
    },
    [addBook, announce],
  );

  const upload = useUploadFlow({ onUploaded, tags });
  const uploadOpen = isDialogOpen(upload.state);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  // Después de cada render: mueve el foco si quedó algo pendiente
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    if (pending.kind !== "reveal") {
      pendingFocusRef.current = null;
      focusElement(pending);
      return;
    }
    // Espera a que se cierre el diálogo y a que la lista del filtro actual esté cargada
    if (uploadOpen || state.status === "loading" || state.tagId !== filter.tagId) return;
    pendingFocusRef.current = null;
    const card = document.getElementById(bookCardId(pending.bookId));
    if (card) revealCard(card);
  });

  function openPicker(event: MouseEvent<HTMLButtonElement>) {
    returnFocusRef.current = event.currentTarget;
    inputRef.current?.click();
  }

  const dragging = useFileDrop((files) => {
    const [file] = files;
    if (!file || !canStart(upload.state) || editing || deleting) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    upload.start(
      file,
      files.length > 1
        ? `Los libros se suben de a uno por vez: se tomó solo «${file.name}».`
        : undefined,
    );
  });

  /** "Ver en la biblioteca" de un duplicado: cierra el diálogo y lleva a la tarjeta */
  function showDuplicate(bookId: string) {
    // El foco no vuelve al botón "Subir": va a la tarjeta
    returnFocusRef.current = null;
    upload.cancel();
    pendingFocusRef.current = { kind: "reveal", bookId };
    if (state.status === "ready" && state.books.some((book) => book.id === bookId)) return;
    if (filter.tagId !== null) {
      // El libro no tiene la etiqueta del filtro: se ve en "Todas"
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete(TAG_PARAM);
        return next;
      });
    } else {
      // La lista no lo tiene (ej. se subió desde otra pestaña): se vuelve a pedir
      library.reload();
    }
  }

  const bookIds = () => state.books.map((book) => book.id);

  function openEdit(book: Book) {
    if (tags.state.status === "error") tags.reload();
    setEditing(book);
  }

  function closeEdit() {
    if (editing) pendingFocusRef.current = { kind: "menu", bookId: editing.id };
    setEditing(null);
  }

  function handleSaved(book: Book) {
    // Si dejó de cumplir el filtro, se va de la grilla y el foco no puede volver a su menú
    pendingFocusRef.current = matchesFilter(book, state.tagId)
      ? { kind: "menu", bookId: book.id }
      : focusAfterRemoval(bookIds(), book.id);
    updateBookInList(book);
    setEditing(null);
    announce("Cambios guardados");
  }

  /** El libro ya no está (borrado acá o desde otra pestaña) */
  function handleRemoved(book: Book, message: string) {
    pendingFocusRef.current = focusAfterRemoval(bookIds(), book.id);
    removeBook(book.id);
    evictCover(book.id);
    setEditing(null);
    setDeleting(null);
    announce(message);
  }

  function closeDelete() {
    if (deleting) pendingFocusRef.current = { kind: "menu", bookId: deleting.id };
    setDeleting(null);
  }

  const activeTag = tagList?.find((tag) => tag.id === filter.tagId) ?? null;
  const emptyLibrary = state.status === "ready" && state.tagId === null && state.books.length === 0;
  // Con filtro se muestra aunque todavía no se sepa si hay libros: el filtro vino de algún lado
  const showHeaderUpload = state.hasBooks === true || filter.tagId !== null;

  return (
    <>
      <title>Biblioteca · PDFBOOK!</title>
      <AppHeader
        actions={
          showHeaderUpload && (
            <button
              id={UPLOAD_BUTTON_ID}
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

        <div className={styles.content}>
          {tagList && tagList.length > 0 && !emptyLibrary && (
            <TagFilterBar tags={tagList} activeTagId={filter.tagId} />
          )}

          <p className="visually-hidden" role="status">
            {state.status === "loading"
              ? "Cargando tu biblioteca…"
              : state.status === "ready" && activeTag
                ? `${state.books.length} ${state.books.length === 1 ? "libro" : "libros"} con la etiqueta «${activeTag.name}»`
                : ""}
          </p>

          {state.status === "loading" && <LibrarySkeleton />}

          {state.status === "error" && (
            <div className={styles.status} role="alert">
              <p>{state.error}</p>
              <button
                type="button"
                className={`${button.button} ${button.secondary}`}
                onClick={library.reload}
              >
                Reintentar
              </button>
            </div>
          )}

          {state.status === "ready" && state.books.length > 0 && (
            <LibraryGrid books={state.books} onEdit={openEdit} onDelete={setDeleting} />
          )}

          {state.status === "ready" && state.books.length === 0 && state.tagId !== null && (
            <div className={styles.status}>
              <p>
                {activeTag
                  ? `No hay libros con la etiqueta «${activeTag.name}»`
                  : "No hay libros con esta etiqueta"}
              </p>
              <Link to="/library" className={`${button.button} ${button.secondary}`}>
                Ver todos
              </Link>
            </div>
          )}

          {emptyLibrary && (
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
                También podés arrastrarlo a esta página.
              </p>
              <button
                id={UPLOAD_BUTTON_ID}
                type="button"
                className={`${button.button} ${button.primary}`}
                onClick={openPicker}
              >
                Subir
              </button>
            </section>
          )}
        </div>
      </main>

      <UploadDialog
        flow={upload}
        inputRef={inputRef}
        returnFocusRef={returnFocusRef}
        onShowDuplicate={showDuplicate}
      />
      {editing && (
        <EditBookDialog
          book={editing}
          tags={tags}
          onSaved={handleSaved}
          onGone={(book) => handleRemoved(book, `«${book.title}» ya no está en tu biblioteca`)}
          onClose={closeEdit}
        />
      )}
      {deleting && (
        <DeleteBookDialog
          book={deleting}
          onDeleted={(book) => handleRemoved(book, `«${book.title}» se borró`)}
          onClose={closeDelete}
        />
      )}
      <DropOverlay visible={dragging && canStart(upload.state) && !editing && !deleting} />
      <Toast message={toast} onDismiss={dismissToast} />
    </>
  );
}
