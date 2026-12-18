import type { Book } from "@pdfbook/shared";
import { BookCard } from "./BookCard";
import styles from "./library.module.css";

type LibraryGridProps = {
  books: readonly Book[];
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
};

export function LibraryGrid({ books, onEdit, onDelete }: LibraryGridProps) {
  return (
    // role="list": Safari le saca la semántica de lista a un <ul> sin viñetas
    <ul className={styles.grid} role="list">
      {books.map((book) => (
        <li key={book.id}>
          <BookCard book={book} onEdit={onEdit} onDelete={onDelete} />
        </li>
      ))}
    </ul>
  );
}

const SKELETON_COUNT = 8;

/** Tarjetas vacías con la misma forma que las reales, mientras carga la lista */
export function LibrarySkeleton() {
  return (
    <ul className={styles.grid} aria-hidden="true">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <li key={index}>
          <div className={`${styles.card} ${styles.skeleton}`}>
            <div className={styles.cover} />
            <div className={styles.body}>
              <div className={styles.title}>
                <span className={styles.skeletonLine} />
                <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
              </div>
              <p className={styles.author}>
                <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
              </p>
              <div className={styles.progress}>
                <p className={styles.progressText}>
                  <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
                </p>
              </div>
              <div className={styles.actions}>
                <span className={`${styles.skeletonBlock} ${styles.action}`} />
                <span className={`${styles.skeletonBlock} ${styles.action}`} />
                <span className={`${styles.skeletonBlock} ${styles.menuButton}`} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
