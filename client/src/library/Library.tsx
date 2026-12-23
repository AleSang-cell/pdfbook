import type { Book } from '@pdfbook/shared';
import { useState } from 'react';
import { BookCard } from './BookCard';
import { DeleteBookDialog } from './DeleteBookDialog';
import { EditBookDialog } from './EditBookDialog';
import { useBooks } from './useBooks';

type OpenDialog = { action: 'edit' | 'delete'; book: Book };

export function Library() {
  const { state, retry, update, remove } = useBooks();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);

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

  if (state.books.length === 0) {
    return <p className="library-message muted">Subí tu primer libro</p>;
  }

  return (
    <>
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
