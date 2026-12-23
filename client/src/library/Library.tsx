import type { Book } from '@pdfbook/shared';
import { useRef, useState } from 'react';
import { BookCard } from './BookCard';
import { DeleteBookDialog } from './DeleteBookDialog';
import { EditBookDialog } from './EditBookDialog';
import { UploadDialog } from './UploadDialog';
import { useBooks } from './useBooks';
import { useFileDrop } from './useFileDrop';

type OpenDialog = { action: 'edit' | 'delete'; book: Book } | { action: 'upload'; file: File };

export function Library() {
  const { state, retry, refresh, add, update, remove } = useBooks();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [hasTooManyFiles, setHasTooManyFiles] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const isDragging = useFileDrop(state.status === 'ready' && !dialog, handleFiles);
  const closeDialog = () => setDialog(null);

  function handleFiles(files: File[]) {
    const [file] = files;
    setHasTooManyFiles(files.length > 1);
    if (file && files.length === 1) setDialog({ action: 'upload', file });
  }

  if (state.status === 'loading') return <p className="loading">Cargando tus libros…</p>;

  if (state.status === 'error') {
    return (
      <div className="library-message" role="alert">
        <p>No pudimos cargar tu biblioteca</p>
        <p className="muted">{state.message}</p>
        <button className="button primary" type="button" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="library-header">
        <h1>Biblioteca</h1>
        <button
          className="button primary"
          type="button"
          onClick={() => fileInput.current?.click()}
        >
          Subir libro
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={({ currentTarget }) => {
            handleFiles(Array.from(currentTarget.files ?? []));
            // Permite volver a elegir el mismo archivo.
            currentTarget.value = '';
          }}
        />
      </div>
      {hasTooManyFiles && (
        <p className="error" role="alert">
          Subí un libro por vez.
        </p>
      )}

      {state.books.length === 0 ? (
        <div className="library-message">
          <div className="empty-shelf" aria-hidden="true" />
          <p>Subí tu primer libro</p>
          <p className="muted">Arrastrá un PDF hasta acá o usá el botón «Subir libro».</p>
        </div>
      ) : (
        <ul className="book-grid">
          {state.books.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              onEdit={() => setDialog({ action: 'edit', book })}
              onDelete={() => setDialog({ action: 'delete', book })}
            />
          ))}
        </ul>
      )}

      {isDragging && (
        <div className="drop-overlay">
          <div className="empty-shelf filled" aria-hidden="true" />
          Soltá el PDF para subirlo
        </div>
      )}

      {dialog?.action === 'upload' && (
        <UploadDialog
          file={dialog.file}
          refreshBooks={refresh}
          onUploaded={add}
          onClose={closeDialog}
        />
      )}
      {dialog?.action === 'edit' && (
        <EditBookDialog
          book={dialog.book}
          onSave={(input) => update(dialog.book.id, input)}
          onClose={closeDialog}
        />
      )}
      {dialog?.action === 'delete' && (
        <DeleteBookDialog
          book={dialog.book}
          onDelete={() => remove(dialog.book.id)}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
