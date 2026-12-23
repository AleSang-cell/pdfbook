import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { NO_FILTER } from '../annotations/annotation-list';
import { getNotesPath, readNotesPlace, toNotesState, type NotesPlace } from '../notes/notes-place';
import { Reader } from '../reader/Reader';
import { ReaderError } from '../reader/ReaderError';
import { useReaderData } from '../reader/useReaderData';

function BookReader({ bookId }: { bookId: string }) {
  const { state, retry } = useReaderData(bookId);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [annotationId] = useState(() => searchParams.get('annotation'));
  const [notesPlace] = useState((): NotesPlace | null => {
    const place = readNotesPlace(location.state);
    // En otra pestaña, la dirección es lo único que llega.
    return place ?? (annotationId ? { filter: NO_FILTER, annotationId } : null);
  });

  if (state.status === 'loading') return <p className="loading">Abriendo el libro…</p>;
  if (state.status === 'error') return <ReaderError message={state.message} onRetry={retry} />;
  return (
    <Reader
      book={state.book}
      initialSettings={state.settings}
      annotationId={annotationId}
      onAnnotationOpened={() => {
        // Ya se usó: al recargar, el libro retoma donde se dejó.
        const next = notesPlace && toNotesState(notesPlace);
        void navigate(`/books/${bookId}`, { replace: true, state: next });
      }}
      back={
        notesPlace
          ? { to: getNotesPath(bookId), state: toNotesState(notesPlace), label: 'Volver a Notas' }
          : { to: '/library', label: 'Volver a la biblioteca' }
      }
    />
  );
}

export function ReaderScreen() {
  const { bookId = '' } = useParams();
  return <BookReader key={bookId} bookId={bookId} />;
}
