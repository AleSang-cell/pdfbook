import type { Annotation, Book } from '@pdfbook/shared';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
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
import { getDeletedMessage, isNotable, type Notable } from '../annotations/notes';
import { UndoNotice } from '../annotations/UndoNotice';
import { useAnnotations } from '../annotations/useAnnotations';
import { Icon } from '../components/Icon';
import { EntryEditor } from './EntryEditor';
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
  const { annotations, isLoaded, error, retry, saveNote, changeColor, remove, restore } =
    useAnnotations(book.id);
  const [editedId, setEditedId] = useState<string | null>(null);
  /** La que se dejó de editar con el teclado: el foco vuelve a su botón. */
  const [refocusedId, setRefocusedId] = useState<string | null>(null);
  /** La última que se borró, mientras se puede deshacer. */
  const [deleted, setDeleted] = useState<Notable | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { filter, annotationId } = readNotesPlace(location.state) ?? INITIAL_PLACE;
  const pages = useMemo(
    () => groupByPage(listAnnotations(annotations, filter, editedId)),
    [annotations, filter, editedId],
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
    const isControl =
      event.target instanceof Element && event.target.closest('a, button, .entry-editor');
    // Si se está editando una, el clic la cierra. Y terminar de seleccionar también es un clic.
    if (isControl || editedId !== null) return;
    if (document.getSelection()?.isCollapsed === false) return;
    if (event.ctrlKey || event.metaKey) {
      window.open(getAnnotationPath(book.id, id));
      return;
    }
    const place = { filter, annotationId: id };
    savePlace(place);
    void navigate(getAnnotationPath(book.id, id), { state: toNotesState(place) });
  }

  function renderActions(annotation: Notable) {
    const place = `${getAnnotationLabel(annotation)}, página ${annotation.page}`;
    return (
      <div className="notes-entry-actions">
        <button
          className="link-button"
          type="button"
          aria-label={`Editar: ${place}`}
          autoFocus={annotation.id === refocusedId}
          onFocus={() => setRefocusedId(null)}
          onClick={() => setEditedId(annotation.id)}
        >
          Editar
        </button>
        <button
          className="link-button danger"
          type="button"
          aria-label={`Borrar: ${place}`}
          onClick={() => {
            remove(annotation.id);
            setDeleted(annotation);
          }}
        >
          Borrar
        </button>
      </div>
    );
  }

  function renderEditor(annotation: Notable) {
    return (
      <EntryEditor
        annotation={annotation}
        // No cambia el color del atajo, que es de la lectura.
        onPickColor={(color) => changeColor(annotation.id, color)}
        onSave={(text) => {
          // Una nota suelta vacía se borra.
          const removed = saveNote(annotation, text);
          if (removed) setDeleted(removed);
        }}
        onClose={(reason) => {
          // Con el clic pudo haber empezado a editarse otra.
          setEditedId((current) => (current === annotation.id ? null : current));
          if (reason === 'keyboard') setRefocusedId(annotation.id);
        }}
      />
    );
  }

  function renderEntry(annotation: Annotation) {
    const { id, page } = annotation;
    const label = getAnnotationLabel(annotation);
    const isEditing = id === editedId;
    return (
      <li
        key={id}
        className={isEditing ? 'notes-entry editing' : 'notes-entry'}
        onClick={(event) => handleEntryClick(event, id)}
      >
        <div className="notes-entry-heading">
          <Link
            ref={id === annotationId ? returnedTo : undefined}
            className="notes-entry-label"
            to={getAnnotationPath(book.id, id)}
            state={toNotesState({ filter, annotationId: id })}
            aria-label={`${label}, página ${page}`}
            // Antes de salir, para que "atrás" vuelva al mismo lugar.
            onClick={() => savePlace({ filter, annotationId: id })}
          >
            {label}
          </Link>
          {isNotable(annotation) && !isEditing && renderActions(annotation)}
        </div>
        <AnnotationText annotation={annotation} isEditing={isEditing} />
        {isNotable(annotation) && isEditing && renderEditor(annotation)}
      </li>
    );
  }

  function renderList() {
    if (!isLoaded) return error ? null : <p className="notes-empty muted">Cargando…</p>;
    if (pages.length === 0) {
      return <p className="notes-empty muted">{getEmptyMessage(annotations)}</p>;
    }
    return pages.map(([page, list]) => (
      <section key={page} className="notes-page" aria-labelledby={`page-${page}`}>
        <h2 id={`page-${page}`}>Página {page}</h2>
        <ul>{list.map(renderEntry)}</ul>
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
      <div className="notes-alerts">
        {error && (
          <div className="reader-alert" role="alert">
            <p>{error.message}</p>
            <button className="button" type="button" onClick={retry}>
              {error.canRetry ? 'Reintentar' : 'Cerrar'}
            </button>
          </div>
        )}
        {deleted && (
          <UndoNotice
            // Si se borra otra, el tiempo empieza de nuevo.
            key={deleted.id}
            message={getDeletedMessage(deleted)}
            onUndo={() => {
              restore(deleted);
              setDeleted(null);
            }}
            onExpire={() => setDeleted(null)}
          />
        )}
      </div>
    </main>
  );
}
