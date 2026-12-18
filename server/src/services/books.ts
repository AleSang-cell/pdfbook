import type { Book, BookUpdate, BookUploadMeta, Tag } from "@pdfbook/shared";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { books, bookTags, tags } from "../db/schema/index.js";
import { HttpError, notFound } from "../lib/http-error.js";
import { isUuid } from "../lib/ids.js";
import { bookFilePaths, deleteBookFiles, hashFile, moveFile } from "./storage.js";
import { assertTagsOwned, tagColumns, tagOrder, unknownTags } from "./tags.js";

export type BookRow = typeof books.$inferSelect;

/** Libro público: nunca expone las rutas de disco ni el hash */
export function toBook(row: BookRow, bookTagList: Tag[]): Book {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    pageCount: row.pageCount,
    fileSize: row.fileSize,
    hasText: row.hasText,
    lastPage: row.lastPage,
    lastPosition: row.lastPosition,
    createdAt: row.createdAt.toISOString(),
    lastReadAt: row.lastReadAt?.toISOString() ?? null,
    tags: bookTagList,
  };
}

const bookNotFound = () => notFound("No se encontró el libro");

const duplicateBook = (bookId: string) =>
  new HttpError(409, "DUPLICATE_BOOK", "Ese libro ya está en tu biblioteca", { bookId });

/** Código de error de PostgreSQL (drizzle envuelve el error de pg en `cause`) */
function pgErrorCode(error: unknown): string | undefined {
  const err = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = err?.cause?.code ?? err?.code;
  return typeof code === "string" ? code : undefined;
}

/** Etiquetas de varios libros en una sola consulta, ordenadas por nombre */
async function tagsByBook(bookIds: string[]): Promise<Map<string, Tag[]>> {
  const result = new Map<string, Tag[]>(bookIds.map((id) => [id, []]));
  if (bookIds.length === 0) return result;
  const rows = await db
    .select({ bookId: bookTags.bookId, ...tagColumns })
    .from(bookTags)
    .innerJoin(tags, eq(tags.id, bookTags.tagId))
    .where(inArray(bookTags.bookId, bookIds))
    .orderBy(tagOrder, tags.id);
  for (const { bookId, ...tag } of rows) result.get(bookId)?.push(tag);
  return result;
}

async function withTags(row: BookRow): Promise<Book> {
  const map = await tagsByBook([row.id]);
  return toBook(row, map.get(row.id) ?? []);
}

/** Fila del libro si es del usuario; si no existe o es de otro, 404 */
export async function getBookRow(userId: string, bookId: string): Promise<BookRow> {
  const [row] = await db
    .select()
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.userId, userId)));
  if (!row) throw bookNotFound();
  return row;
}

async function findBookIdByHash(userId: string, fileHash: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.userId, userId), eq(books.fileHash, fileHash)));
  return row?.id;
}

/**
 * Libros del usuario, los leídos más recientemente primero y después los más nuevos.
 * Con `tagId`, solo los que tienen esa etiqueta (un id inválido o ajeno da lista vacía).
 */
export async function listBooks(userId: string, tagId?: string): Promise<Book[]> {
  if (tagId !== undefined && !isUuid(tagId)) return [];

  const filters = [eq(books.userId, userId)];
  if (tagId !== undefined) {
    // El join con tags asegura que la etiqueta también sea del usuario
    const withTag = db
      .select({ bookId: bookTags.bookId })
      .from(bookTags)
      .innerJoin(tags, eq(tags.id, bookTags.tagId))
      .where(and(eq(bookTags.tagId, tagId.toLowerCase()), eq(tags.userId, userId)));
    filters.push(inArray(books.id, withTag));
  }

  const rows = await db
    .select()
    .from(books)
    .where(and(...filters))
    .orderBy(sql`${books.lastReadAt} DESC NULLS LAST`, desc(books.createdAt), desc(books.id));
  const map = await tagsByBook(rows.map((row) => row.id));
  return rows.map((row) => toBook(row, map.get(row.id) ?? []));
}

export async function getBook(userId: string, bookId: string): Promise<Book> {
  return withTags(await getBookRow(userId, bookId));
}

export type UploadedBookFiles = {
  /** Rutas absolutas de los temporales de multer */
  pdfPath: string;
  coverPath: string;
  /** Tamaño real del PDF en bytes */
  pdfSize: number;
};

export async function uploadBook(
  userId: string,
  meta: BookUploadMeta,
  files: UploadedBookFiles,
): Promise<Book> {
  const fileHash = await hashFile(files.pdfPath);
  const existingId = await findBookIdByHash(userId, fileHash);
  if (existingId) throw duplicateBook(existingId);

  const tagIds = meta.tagIds ?? [];
  await assertTagsOwned(userId, tagIds);

  // El id se pide antes del INSERT porque las rutas de los archivos dependen de él
  const idResult = await db.execute<{ id: string }>(sql`SELECT uuidv7() AS id`);
  const bookId = idResult.rows[0]!.id;
  const paths = bookFilePaths(userId, bookId);

  try {
    await moveFile(files.pdfPath, paths.pdf);
    await moveFile(files.coverPath, paths.cover);

    const row = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(books)
        .values({
          id: bookId,
          userId,
          title: meta.title,
          author: meta.author ?? null,
          filePath: paths.pdf,
          coverPath: paths.cover,
          fileSize: files.pdfSize,
          // page_count y has_text los calcula el navegador con PDF.js: el server no renderiza
          // PDFs, así que confía en lo que manda el cliente (solo afecta a sus propios libros)
          pageCount: meta.pageCount,
          hasText: meta.hasText,
          fileHash,
        })
        .returning();
      if (tagIds.length > 0) {
        await tx.insert(bookTags).values(tagIds.map((tagId) => ({ bookId, tagId })));
      }
      return inserted!;
    });

    return await withTags(row);
  } catch (error) {
    await deleteBookFiles(userId, bookId).catch((cleanupError: unknown) => {
      console.error(`No se pudieron borrar los archivos del libro ${bookId}:`, cleanupError);
    });

    const code = pgErrorCode(error);
    // Dos subidas del mismo PDF a la vez: las dos pasan el chequeo y gana el primer INSERT
    if (code === "23505") {
      const winnerId = await findBookIdByHash(userId, fileHash);
      if (winnerId) throw duplicateBook(winnerId);
    }
    // Una etiqueta se borró entre el chequeo y el INSERT
    if (code === "23503") throw unknownTags();
    throw error;
  }
}

export async function updateBook(userId: string, bookId: string, input: BookUpdate): Promise<Book> {
  await getBookRow(userId, bookId);
  if (input.tagIds) await assertTagsOwned(userId, input.tagIds);

  try {
    await db.transaction(async (tx) => {
      const fields: Partial<Pick<BookRow, "title" | "author">> = {};
      if (input.title !== undefined) fields.title = input.title;
      if (input.author !== undefined) fields.author = input.author;
      if (Object.keys(fields).length > 0) {
        await tx
          .update(books)
          .set(fields)
          .where(and(eq(books.id, bookId), eq(books.userId, userId)));
      }

      if (input.tagIds) {
        // Reemplaza el conjunto completo de etiquetas
        await tx.delete(bookTags).where(eq(bookTags.bookId, bookId));
        if (input.tagIds.length > 0) {
          await tx.insert(bookTags).values(input.tagIds.map((tagId) => ({ bookId, tagId })));
        }
      }
    });
  } catch (error) {
    if (pgErrorCode(error) === "23503") throw unknownTags();
    throw error;
  }

  // Si el libro se borró mientras tanto, esto responde 404
  return getBook(userId, bookId);
}

export async function deleteBook(userId: string, bookId: string): Promise<void> {
  // Las filas de book_tags se borran por la cascada
  const [deleted] = await db
    .delete(books)
    .where(and(eq(books.id, bookId), eq(books.userId, userId)))
    .returning({ id: books.id });
  if (!deleted) throw bookNotFound();

  // El libro ya no existe para el usuario: si fallan los archivos, solo se loguea
  try {
    await deleteBookFiles(userId, bookId);
  } catch (error) {
    console.error(`No se pudieron borrar los archivos del libro ${bookId}:`, error);
  }
}
