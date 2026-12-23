import type { Book } from '@pdfbook/shared';
import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  getAnnotationLabel,
  getEmptyMessage,
  groupByPage,
  listAnnotations,
  NO_FILTER,
  type AnnotationFilter,
} from '../annotations/annotation-list';
import { AnnotationFilters } from '../annotations/AnnotationFilters';
import { AnnotationText } from '../annotations/AnnotationText';
import { useAnnotations } from '../annotations/useAnnotations';
import { Icon } from '../components/Icon';
import {
  getAnnotationPath,
  getNotesPath,
  readNotesPlace,
  toNotesState,
  type NotesPlace,
} from './notes-place';

const INITIAL_PLACE: NotesPlace = { filter: NO_FILTER, annotationId: null };

/** Todas las anotaciones de un libro, para repasarlas sin el PDF. */
export function NotesView({ book }: { book: Book }) {
  const { annotations, isLoaded, error, retry } = useAnnotations(book.id);
  const navigate = useNavigate();
  const location = useLocation();
  const { filter, annotationId } = readNotesPlace(location.state) ?? INITIAL_PLACE;
  const pages = useMemo(
    () => groupByPage(listAnnotations(annotations, filter)),
    [annotations, filter],
  );

  // Al volver del lector, muestra la anotación que se había abierto.
  const returnedTo = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!isLoaded) return;
    returnedTo.current?.focus({ preventScroll: true });
    returnedTo.current?.scrollIntoView({ block: 'center' });
  }, [isLoaded]);

  function savePlace(place: NotesPlace) {
    void navigate(getNotesPath(book.id), { replace: true, state: toNotesState(place) });
  }

  const setFilter = (next: AnnotationFilter) => savePlace({ filter: next, annotationId: null });

  /** El enlace es solo el rótulo: el texto de un enlace no se puede seleccionar para copiarlo. */
  function handleEntryClick(event: MouseEvent, id: string) {
    const isLink = event.target instanceof Element && event.target.closest('a');
    // Terminar de seleccionar también es un clic.
    if (isLink || document.getSelection()?.isCollapsed === false) return;
    if (event.ctrlKey || event.metaKey) {
      window.open(getAnnotationPath(book.id, id));
      return;
    }
    const place = { filter, annotationId: id };
    savePlace(place);
    void navigate(getAnnotationPath(book.id, id), { state: toNotesState(place) });
  }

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
            <li
              key={annotation.id}
              className="notes-entry"
              onClick={(event) => handleEntryClick(event, annotation.id)}
            >
              <Link
                ref={annotation.id === annotationId ? returnedTo : undefined}
                className="notes-entry-label"
                to={getAnnotationPath(book.id, annotation.id)}
                state={toNotesState({ filter, annotationId: annotation.id })}
                aria-label={`${getAnnotationLabel(annotation)}, página ${page}`}
                // Antes de salir, para que "atrás" vuelva al mismo lugar.
                onClick={() => savePlace({ filter, annotationId: annotation.id })}
              >
                {getAnnotationLabel(annotation)}
              </Link>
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
        <Link
          className="button"
          to={`/books/${book.id}`}
          state={toNotesState({ filter, annotationId: null })}
        >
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
