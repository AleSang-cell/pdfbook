import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { Dialog } from '../components/Dialog';
import type { TagUse } from './tag-filter';

interface ManageTagsDialogProps {
  tags: TagUse[];
  onDelete: (tagId: string) => Promise<void>;
  onClose: () => void;
}

const getUseLabel = (count: number) => (count === 1 ? '1 libro' : `${count} libros`);

export function ManageTagsDialog({ tags, onDelete, onClose }: ManageTagsDialogProps) {
  /** La que está en uso y espera la confirmación. */
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Al abrirse, el foco iría al primer «Borrar».
  useEffect(() => closeButton.current?.focus(), []);

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      await onDelete(id);
      setConfirmingId(null);
      // El botón que se tocó desaparece.
      closeButton.current?.focus();
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Dialog title="Etiquetas" isBusy={deletingId !== null} onClose={onClose}>
      {tags.length === 0 ? (
        <p className="muted">No tenés etiquetas. Se crean al subir o editar un libro.</p>
      ) : (
        <ul className="managed-tags">
          {tags.map(({ id, name, bookCount }) =>
            id === confirmingId ? (
              <li key={id} className="confirming">
                <p>
                  ¿Borrar <strong>{name}</strong>? Se la vas a sacar a {getUseLabel(bookCount)}. Los
                  libros no se borran.
                </p>
                <div className="form-actions">
                  <button
                    className="button"
                    type="button"
                    autoFocus
                    disabled={deletingId !== null}
                    onClick={() => {
                      setConfirmingId(null);
                      closeButton.current?.focus();
                    }}
                  >
                    Cancelar
                  </button>
                  <button
                    className="button danger"
                    type="button"
                    disabled={deletingId !== null}
                    onClick={() => void handleDelete(id)}
                  >
                    Borrar
                  </button>
                </div>
              </li>
            ) : (
              <li key={id}>
                <span className="managed-tag-name">{name}</span>
                <span className="muted">{bookCount > 0 ? getUseLabel(bookCount) : 'Sin libros'}</span>
                <button
                  className="link-button danger"
                  type="button"
                  aria-label={`Borrar ${name}`}
                  disabled={deletingId !== null}
                  onClick={() => {
                    if (bookCount > 0) setConfirmingId(id);
                    else void handleDelete(id);
                  }}
                >
                  Borrar
                </button>
              </li>
            ),
          )}
        </ul>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button
          ref={closeButton}
          className="button"
          type="button"
          disabled={deletingId !== null}
          onClick={onClose}
        >
          Cerrar
        </button>
      </div>
    </Dialog>
  );
}
