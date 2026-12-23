import type { Book } from '@pdfbook/shared';
import { useEffect, useState } from 'react';
import { fetchBook } from '../api/books';
import { getErrorMessage } from '../api/client';

type BookState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; book: Book };

/** Para pedir otro libro hay que volver a montar el componente. */
export function useBook(id: string) {
  const [state, setState] = useState<BookState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchBook(id, controller.signal).then(
      (book) => {
        if (!controller.signal.aborted) setState({ status: 'ready', book });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', message: getErrorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [id, attempt]);

  return {
    state,
    retry() {
      setState({ status: 'loading' });
      setAttempt((current) => current + 1);
    },
  };
}
