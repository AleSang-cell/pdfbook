import type { Book } from "@pdfbook/shared";
import { Link } from "react-router";
import button from "../../styles/button.module.css";
import { BookCover } from "./BookCover";
import { CardMenu } from "./CardMenu";
import { bookCardId, bookMenuButtonId, bookTitleId, readingProgress } from "./library-view";
import styles from "./library.module.css";

type BookCardProps = {
  book: Book;
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
};

/**
 * Tarjeta de un libro. El <article> toma su nombre del título y puede recibir el foco desde
 * el código (tabIndex -1: no es una parada más del Tab).
 */
export function BookCard({ book, onEdit, onDelete }: BookCardProps) {
  const progress = readingProgress(book);

  return (
    <article
      id={bookCardId(book.id)}
      className={styles.card}
      aria-labelledby={bookTitleId(book.id)}
      tabIndex={-1}
    >
      <BookCover bookId={book.id} title={book.title} />
      <div className={styles.body}>
        <h2 id={bookTitleId(book.id)} className={styles.title} title={book.title}>
          {book.title}
        </h2>
        <p className={styles.author} title={book.author ?? undefined}>
          {book.author}
        </p>
        <div className={styles.progress}>
          {progress.started ? (
            <>
              <div className={styles.progressTrack} aria-hidden="true">
                <div
                  className={styles.progressBar}
                  style={{ width: `${progress.fraction * 100}%` }}
                />
              </div>
              <p className={styles.progressText}>{progress.label}</p>
            </>
          ) : (
            <p className={styles.progressText}>Sin empezar</p>
          )}
        </div>
        <div className={styles.actions}>
          <Link
            to={`/books/${book.id}/read`}
            className={`${button.button} ${button.primary} ${styles.action}`}
          >
            Leer<span className="visually-hidden"> «{book.title}»</span>
          </Link>
          <Link
            to={`/books/${book.id}/notes`}
            className={`${button.button} ${button.secondary} ${styles.action}`}
          >
            Notas<span className="visually-hidden"> de «{book.title}»</span>
          </Link>
          <CardMenu
            bookTitle={book.title}
            buttonId={bookMenuButtonId(book.id)}
            onEdit={() => onEdit(book)}
            onDelete={() => onDelete(book)}
          />
        </div>
      </div>
    </article>
  );
}
