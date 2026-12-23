import type { Book } from '@pdfbook/shared';
import { Link } from 'react-router';
import { BookCover } from './BookCover';

interface BookCardProps {
  book: Book;
  onEdit: () => void;
  onDelete: () => void;
}

export function BookCard({ book, onEdit, onDelete }: BookCardProps) {
  return (
    <li className="book-card">
      <BookCover bookId={book.id} />
      <h2 title={book.title}>{book.title}</h2>
      {book.author && (
        <p className="book-author muted" title={book.author}>
          {book.author}
        </p>
      )}
      <div className="book-actions">
        <Link className="link-button strong" to={`/books/${book.id}`} aria-label={`Leer ${book.title}`}>
          Leer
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
