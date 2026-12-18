import type { Book } from "@pdfbook/shared";
import { useId, useState } from "react";
import { Modal } from "../../components/Modal";
import { ApiRequestError } from "../../lib/api";
import { deleteBook } from "../../lib/books-api";
import button from "../../styles/button.module.css";
import dialog from "../../styles/dialog.module.css";

type DeleteBookDialogProps = {
  book: Book;
  /** También si ya no existía (404): para el usuario el resultado es el mismo */
  onDeleted: (book: Book) => void;
  onClose: () => void;
};

/** Confirmación antes de DELETE /books/:id. El foco arranca en "Cancelar" */
export function DeleteBookDialog({ book, onDeleted, onClose }: DeleteBookDialogProps) {
  const headingId = useId();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteBook(book.id);
      onDeleted(book);
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.error.code === "NOT_FOUND") {
        onDeleted(book);
        return;
      }
      setError(
        caught instanceof ApiRequestError
          ? caught.message
          : "No se pudo borrar el libro. Probá de nuevo",
      );
      setDeleting(false);
    }
  }

  const cancel = () => {
    if (!deleting) onClose();
  };

  return (
    <Modal labelledBy={headingId} onClose={cancel} size="small">
      <div className={dialog.panel}>
        <h2 id={headingId} className={dialog.heading}>
          ¿Borrar «{book.title}»?
        </h2>
        <p>Se van a borrar el libro y todas sus anotaciones. No se puede deshacer.</p>
        {error && (
          <p className={dialog.errorMessage} role="alert">
            {error}
          </p>
        )}
        <div className={dialog.actions}>
          <button
            type="button"
            className={`${button.button} ${button.secondary}`}
            onClick={cancel}
            aria-disabled={deleting || undefined}
            data-autofocus=""
          >
            Cancelar
          </button>
          <button
            type="button"
            className={`${button.button} ${button.danger}`}
            onClick={() => void confirm()}
            aria-disabled={deleting || undefined}
          >
            {deleting ? "Borrando…" : "Borrar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
