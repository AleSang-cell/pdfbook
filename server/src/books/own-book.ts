import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { books } from '../db/schema';
import { HttpError } from '../http-error';

// Un libro ajeno responde lo mismo que uno inexistente, para no revelar que existe.
export const bookNotFound = () => new HttpError(404, 'No encontramos ese libro');

export function isOwnBook(userId: string, bookId: string) {
  // PostgreSQL falla al comparar un uuid con un texto que no lo es.
  if (!z.uuid().safeParse(bookId).success) throw bookNotFound();
  return and(eq(books.id, bookId), eq(books.userId, userId));
}
