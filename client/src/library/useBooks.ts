import type { Book, Tag, UpdateBookInput } from '@pdfbook/shared';
import { useEffect, useState } from 'react';
import { deleteBook, fetchBooks, updateBook } from '../api/books';
import { deleteTag, fetchTags } from '../api/tags';
import { getErrorMessage } from '../api/client';

type BooksState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; books: Book[] };

/** `isIdle` es `false` mientras se edita algo: al terminar, vuelve a pedir las etiquetas. */
export function useBooks(isIdle: boolean) {
  const [state, setState] = useState<BooksState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [tags, setTags] = useState<Tag[]>([]);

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

  // Los libros ya traen las suyas: esto suma las que no tiene ninguno.
  useEffect(() => {
    if (!isIdle) return;
    const controller = new AbortController();
    fetchTags(controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setTags(loaded);
      },
      (error: unknown) => {
        if (!controller.signal.aborted) console.error(error);
      },
    );
    return () => controller.abort();
  }, [isIdle, attempt]);

  function changeBooks(change: (books: Book[]) => Book[]) {
    setState((current) =>
      current.status === 'ready' ? { ...current, books: change(current.books) } : current,
    );
  }

  return {
    state,
    tags,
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
    /** Los libros que la tenían quedan sin ella. */
    async removeTag(id: string) {
      await deleteTag(id);
      const withoutTag = (list: Tag[]) => list.filter((tag) => tag.id !== id);
      setTags(withoutTag);
      changeBooks((books) => books.map((book) => ({ ...book, tags: withoutTag(book.tags) })));
    },
  };
}
