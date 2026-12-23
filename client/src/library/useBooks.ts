import type { Book, UpdateBookInput } from '@pdfbook/shared';
import { useEffect, useState } from 'react';
import { deleteBook, fetchBooks, updateBook } from '../api/books';
import { ApiRequestError } from '../api/client';

type BooksState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; books: Book[] };

export function useBooks() {
  const [state, setState] = useState<BooksState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchBooks(controller.signal).then(
      (books) => {
        if (!controller.signal.aborted) setState({ status: 'ready', books });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (!(error instanceof ApiRequestError)) console.error(error);
        setState({
          status: 'error',
          message:
            error instanceof ApiRequestError ? error.message : 'Ocurrió un error inesperado.',
        });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  function changeBooks(change: (books: Book[]) => Book[]) {
    setState((current) =>
      current.status === 'ready' ? { ...current, books: change(current.books) } : current,
    );
  }

  return {
    state,
    retry() {
      setState({ status: 'loading' });
      setAttempt((current) => current + 1);
    },
    async update(id: string, input: UpdateBookInput) {
      const updated = await updateBook(id, input);
      changeBooks((books) => books.map((book) => (book.id === id ? updated : book)));
    },
    async remove(id: string) {
      await deleteBook(id);
      changeBooks((books) => books.filter((book) => book.id !== id));
    },
  };
}
