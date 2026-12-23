import { randomUUID } from 'node:crypto';
import {
  createBookSchema,
  readingProgressSchema,
  updateBookSchema,
  type Book,
} from '@pdfbook/shared';
import { and, desc, eq } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { getUserId } from '../auth/require-auth';
import type { Database } from '../db/client';
import { books } from '../db/schema';
import { HttpError, parseBody } from '../http-error';
import { hashFile, type BookFiles } from './files';
import { createReceiveUpload, discardUploadedFiles, readUploadedFiles } from './upload';

interface BooksRouterOptions {
  db: Database;
  requireAuth: RequestHandler;
  bookFiles: BookFiles;
}

function toPublicProgress({
  lastPage,
  lastPosition,
  lastReadAt,
}: typeof books.$inferSelect): Book['progress'] {
  if (lastPage === null || lastPosition === null || lastReadAt === null) return null;
  return { lastPage, lastPosition, lastReadAt: lastReadAt.toISOString() };
}

function toPublicBook(book: typeof books.$inferSelect): Book {
  const { id, title, author, fileSize, fileHash, pageCount, hasText, createdAt } = book;
  return {
    id,
    title,
    author,
    fileSize,
    fileHash,
    pageCount,
    hasText,
    createdAt: createdAt.toISOString(),
    progress: toPublicProgress(book),
  };
}

// Un libro ajeno responde lo mismo que uno inexistente, para no revelar que existe.
const bookNotFound = () => new HttpError(404, 'No encontramos ese libro');

function isOwnBook(userId: string, bookId: string) {
  // PostgreSQL falla al comparar un uuid con un texto que no lo es.
  if (!z.uuid().safeParse(bookId).success) throw bookNotFound();
  return and(eq(books.id, bookId), eq(books.userId, userId));
}

export function createBooksRouter({ db, requireAuth, bookFiles }: BooksRouterOptions) {
  const router = Router();

  async function findBook(userId: string, bookId: string) {
    const [book] = await db.select().from(books).where(isOwnBook(userId, bookId));
    if (!book) throw bookNotFound();
    return book;
  }

  router.use(requireAuth);
  router.use((_req, res, next) => {
    // El navegador puede guardar la respuesta, pero siempre la vuelve a validar con el servidor.
    res.set('Cache-Control', 'private, no-cache');
    next();
  });

  router.get('/', async (_req, res) => {
    const rows = await db
      .select()
      .from(books)
      .where(eq(books.userId, getUserId(res)))
      .orderBy(desc(books.createdAt), desc(books.id));
    res.json(rows.map(toPublicBook));
  });

  router.post('/', createReceiveUpload(bookFiles.tempDir), async (req, res) => {
    const userId = getUserId(res);
    const id = randomUUID();
    const paths = bookFiles.getPaths(userId, id);

    try {
      const { pdf, cover } = await readUploadedFiles(req);
      const input = parseBody(createBookSchema, req.body);
      const fileHash = await hashFile(pdf.path);

      const book = await db.transaction(async (tx) => {
        // Si hay otra subida del mismo archivo en curso, espera a que termine y detecta el conflicto.
        const [row] = await tx
          .insert(books)
          .values({ ...input, ...paths, id, userId, fileHash, fileSize: pdf.size })
          .onConflictDoNothing({ target: [books.userId, books.fileHash] })
          .returning();
        if (!row) throw new HttpError(409, 'Ese libro ya está en tu biblioteca');

        // Dentro de la transacción: si no se pueden guardar los archivos, tampoco queda la fila.
        await bookFiles.store({ pdf: pdf.path, cover: cover.path }, paths);
        return row;
      });

      res.status(201).json(toPublicBook(book));
    } catch (error) {
      await bookFiles.remove(paths).catch(() => {});
      throw error;
    } finally {
      await discardUploadedFiles(req);
    }
  });

  router.get('/:id', async (req, res) => {
    res.json(toPublicBook(await findBook(getUserId(res), req.params.id)));
  });

  router.patch('/:id', async (req, res) => {
    const input = parseBody(updateBookSchema, req.body);
    const [book] = await db
      .update(books)
      .set(input)
      .where(isOwnBook(getUserId(res), req.params.id))
      .returning();
    if (!book) throw bookNotFound();

    res.json(toPublicBook(book));
  });

  router.delete('/:id', async (req, res) => {
    await db.transaction(async (tx) => {
      const [book] = await tx
        .delete(books)
        .where(isOwnBook(getUserId(res), req.params.id))
        .returning();
      if (!book) throw bookNotFound();

      // Si no se pueden borrar los archivos, el libro sigue en la base y se puede reintentar.
      await bookFiles.remove(book);
    });
    res.status(204).end();
  });

  router.put('/:id/progress', async (req, res) => {
    const userId = getUserId(res);
    const { pageCount } = await findBook(userId, req.params.id);
    const progress = parseBody(
      readingProgressSchema.refine(({ lastPage }) => lastPage <= pageCount, {
        error: 'El libro no tiene esa página',
        path: ['lastPage'],
      }),
      req.body,
    );

    const updated = await db
      .update(books)
      .set({ ...progress, lastReadAt: new Date() })
      .where(isOwnBook(userId, req.params.id))
      .returning({ id: books.id });
    if (updated.length === 0) throw bookNotFound();

    res.status(204).end();
  });

  // `sendFile` atiende el header Range: el lector pide el PDF por partes.
  router.get('/:id/file', async (req, res) => {
    const { filePath } = await findBook(getUserId(res), req.params.id);
    res.sendFile(filePath, { root: bookFiles.uploadsDir, cacheControl: false });
  });

  router.get('/:id/cover', async (req, res) => {
    const { coverPath } = await findBook(getUserId(res), req.params.id);
    res.sendFile(coverPath, { root: bookFiles.uploadsDir, cacheControl: false });
  });

  return router;
}
