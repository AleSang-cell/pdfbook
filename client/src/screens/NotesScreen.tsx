import { useParams } from 'react-router';
import { NotesView } from '../notes/NotesView';
import { useBook } from '../notes/useBook';
import { ReaderError } from '../reader/ReaderError';

function BookNotes({ bookId }: { bookId: string }) {
  const { state, retry } = useBook(bookId);

  if (state.status === 'loading') return <p className="loading">Abriendo tus notas…</p>;
  if (state.status === 'error') return <ReaderError message={state.message} onRetry={retry} />;
  return <NotesView book={state.book} />;
}

export function NotesScreen() {
  const { bookId = '' } = useParams();
  return <BookNotes key={bookId} bookId={bookId} />;
}
