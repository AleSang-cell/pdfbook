import type { Book } from '@pdfbook/shared';
import { Link } from 'react-router';
import { getNotesPath } from '../notes/notes-place';
import { BookCover } from './BookCover';
import { getProgressPercent } from './progress-percent';

interface BookCardProps {
  book: Book;
  onEdit: () => void;
  onDelete: () => void;
}

export function BookCard({ book, onEdit, onDelete }: BookCardProps) {
  const percent = getProgressPercent(book);
  const tagNames = book.tags.map(({ name }) => name).join(' · ');

  return (
    <li className="book-card">
      <BookCover bookId={book.id} />
      <h2 title={book.title}>{book.title}</h2>
      {book.author && (
        <p className="book-author muted" title={book.author}>
          {book.author}
        </p>
      )}
      {tagNames && (
        <p className="book-tags muted" title={tagNames}>
          {tagNames}
        </p>
      )}
      {percent !== null && (
        <div className="book-progress">
          <div
            className="book-progress-bar"
            role="progressbar"
            aria-label={`Progreso de ${book.title}`}
            aria-valuenow={percent}
          >
            <div style={{ width: `${percent}%` }} />
          </div>
          <span className="muted" aria-hidden="true">
            {percent} %
          </span>
        </div>
      )}
      <div className="book-actions">
        <Link className="link-button strong" to={`/books/${book.id}`} aria-label={`Leer ${book.title}`}>
          Leer
        </Link>
        <Link
          className="link-button"
          to={getNotesPath(book.id)}
          aria-label={`Notas de ${book.title}`}
        >
          Notas
        </Link>
        <button
          className="link-button"
          type="button"
          aria-label={`Editar ${book.title}`}
          onClick={onEdit}
        >
          Editar
        </button>
        <button
          className="link-button danger"
          type="button"
          aria-label={`Borrar ${book.title}`}
          onClick={onDelete}
        >
          Borrar
        </button>
      </div>
    </li>
  );
}
