import type { Tag } from '@pdfbook/shared';
import { and, eq, inArray, notInArray } from 'drizzle-orm';
import type { Database } from '../db/client';
import { bookTags, tags } from '../db/schema';
import { HttpError } from '../http-error';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** En español: con el orden de la base, «Álgebra» podría quedar después de la zeta. */
export function sortTags(list: Tag[]) {
  return list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Las etiquetas de los libros del usuario, o de uno solo. */
export async function findBookTags(db: Database | Transaction, userId: string, bookId?: string) {
  const rows = await db
    .select({ bookId: bookTags.bookId, id: tags.id, name: tags.name })
    .from(bookTags)
    .innerJoin(tags, eq(bookTags.tagId, tags.id))
    .where(and(eq(tags.userId, userId), bookId ? eq(bookTags.bookId, bookId) : undefined));

  const tagsByBook = new Map<string, Tag[]>();
  for (const { bookId, id, name } of rows) {
    const current = tagsByBook.get(bookId);
    if (current) current.push({ id, name });
    else tagsByBook.set(bookId, [{ id, name }]);
  }
  for (const list of tagsByBook.values()) sortTags(list);
  return tagsByBook;
}

/** Reemplaza las etiquetas de un libro. Quien llama ya comprobó que el libro es del usuario. */
export async function setBookTags(
  tx: Transaction,
  { userId, bookId, tagIds }: { userId: string; bookId: string; tagIds: string[] },
) {
  if (tagIds.length > 0) {
    // Con el bloqueo, no se pueden borrar hasta que termine.
    const own = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.userId, userId), inArray(tags.id, tagIds)))
      .for('key share');
    // Una ajena responde lo mismo que una inexistente, para no revelar que existe.
    if (own.length !== tagIds.length) {
      const message = 'Alguna de las etiquetas ya no existe';
      throw new HttpError(400, message, { tagIds: [message] });
    }
  }

  await tx
    .delete(bookTags)
    .where(and(eq(bookTags.bookId, bookId), notInArray(bookTags.tagId, tagIds)));
  if (tagIds.length > 0) {
    await tx
      .insert(bookTags)
      .values(tagIds.map((tagId) => ({ bookId, tagId })))
      .onConflictDoNothing();
  }
}
