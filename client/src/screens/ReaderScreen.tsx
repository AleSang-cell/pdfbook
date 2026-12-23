import { useParams } from 'react-router';
import { Reader } from '../reader/Reader';
import { ReaderError } from '../reader/ReaderError';
import { useBook } from '../reader/useBook';

function BookReader({ bookId }: { bookId: string }) {
  const { state, retry } = useBook(bookId);

  if (state.status === 'loading') return <p className="loading">Abriendo el libro…</p>;
  if (state.status === 'error') return <ReaderError message={state.message} onRetry={retry} />;
  return <Reader book={state.book} />;
}

export function ReaderScreen() {
  const { bookId = '' } = useParams();
  return <BookReader key={bookId} bookId={bookId} />;
}
