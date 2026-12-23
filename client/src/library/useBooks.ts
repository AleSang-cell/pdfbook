import type { Book, UpdateBookInput } from '@pdfbook/shared';
import { useEffect, useState } from 'react';
import { deleteBook, fetchBooks, updateBook } from '../api/books';
import { getErrorMessage } from '../api/client';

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
        setState({ status: 'error', message: getErrorMessage(error) });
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
    /** Vuelve a pedir la lista sin ocultar la que está en pantalla. */
    async refresh() {
      const books = await fetchBooks();
      setState({ status: 'ready', books });
      return books;
    },
    add(book: Book) {
      changeBooks((books) => [book, ...books.filter(({ id }) => id !== book.id)]);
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
