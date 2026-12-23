import type { Book } from '@pdfbook/shared';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  getAnnotationLabel,
  getEmptyMessage,
  groupByPage,
  listAnnotations,
  NO_FILTER,
} from '../annotations/annotation-list';
import { AnnotationFilters } from '../annotations/AnnotationFilters';
import { AnnotationText } from '../annotations/AnnotationText';
import { useAnnotations } from '../annotations/useAnnotations';
import { Icon } from '../components/Icon';

/** Todas las anotaciones de un libro, para repasarlas sin el PDF. */
export function NotesView({ book }: { book: Book }) {
  const { annotations, isLoaded, error, retry } = useAnnotations(book.id);
  const [filter, setFilter] = useState(NO_FILTER);
  const pages = useMemo(
    () => groupByPage(listAnnotations(annotations, filter)),
    [annotations, filter],
  );

  function renderList() {
    if (!isLoaded) return error ? null : <p className="notes-empty muted">Cargando…</p>;
    if (pages.length === 0) {
      return <p className="notes-empty muted">{getEmptyMessage(annotations)}</p>;
    }
    return pages.map(([page, list]) => (
      <section key={page} className="notes-page" aria-labelledby={`page-${page}`}>
        <h2 id={`page-${page}`}>Página {page}</h2>
        <ul>
          {list.map((annotation) => (
            <li key={annotation.id} className="notes-entry">
              <span className="notes-entry-label">{getAnnotationLabel(annotation)}</span>
              <AnnotationText annotation={annotation} />
            </li>
          ))}
        </ul>
      </section>
    ));
  }

  return (
    <main className="notes-view">
      <div className="notes-heading">
        <Link className="icon-button" to="/library" aria-label="Volver a la biblioteca">
          <Icon>
            <path d="m12.5 4-6 6 6 6" />
          </Icon>
        </Link>
        <p className="notes-book-title" title={book.title}>
          {book.title}
        </p>
        <Link className="button" to={`/books/${book.id}`}>
          Leer
        </Link>
      </div>
      <h1>Notas</h1>
      <AnnotationFilters filter={filter} onFilter={setFilter} />
      {renderList()}
      {error && (
        <div className="notes-alerts">
          <div className="reader-alert" role="alert">
            <p>{error.message}</p>
            <button className="button" type="button" onClick={retry}>
              {error.canRetry ? 'Reintentar' : 'Cerrar'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
