import { useParams } from 'react-router';
import { Reader } from '../reader/Reader';
import { ReaderError } from '../reader/ReaderError';
import { useReaderData } from '../reader/useReaderData';

function BookReader({ bookId }: { bookId: string }) {
  const { state, retry } = useReaderData(bookId);

  if (state.status === 'loading') return <p className="loading">Abriendo el libro…</p>;
  if (state.status === 'error') return <ReaderError message={state.message} onRetry={retry} />;
  return <Reader book={state.book} initialSettings={state.settings} />;
}

export function ReaderScreen() {
  const { bookId = '' } = useParams();
  return <BookReader key={bookId} bookId={bookId} />;
}
