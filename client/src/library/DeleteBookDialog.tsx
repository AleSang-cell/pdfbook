import type { Book } from '@pdfbook/shared';
import { useState } from 'react';
import { getErrorMessage } from '../api/client';
import { Dialog } from '../components/Dialog';

interface DeleteBookDialogProps {
  book: Book;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

export function DeleteBookDialog({ book, onDelete, onClose }: DeleteBookDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setIsDeleting(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch (error) {
      setError(getErrorMessage(error));
      setIsDeleting(false);
    }
  }

  return (
    <Dialog title="¿Borrar este libro?" isBusy={isDeleting} onClose={onClose}>
      <p>
        Se va a borrar <strong>{book.title}</strong> de tu biblioteca, junto con su PDF. No se puede
        deshacer.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className="button" type="button" disabled={isDeleting} onClick={onClose}>
          Cancelar
        </button>
        <button
          className="button danger"
          type="button"
          disabled={isDeleting}
          onClick={() => void handleDelete()}
        >
          Borrar
        </button>
      </div>
    </Dialog>
  );
}
