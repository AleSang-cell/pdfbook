import {
  annotationFiltersSchema,
  annotationSchema,
  createAnnotationSchema,
  updateHighlightSchema,
  updatePageNoteSchema,
  type Annotation,
  type AnnotationType,
} from '@pdfbook/shared';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { getUserId } from '../auth/require-auth';
import { bookNotFound, isOwnBook } from '../books/own-book';
import type { Database } from '../db/client';
import { annotations, books } from '../db/schema';
import { HttpError, parseBody } from '../http-error';

interface AnnotationsRouterOptions {
  db: Database;
  requireAuth: RequestHandler;
}

/** El esquema descarta las columnas que no son de su tipo. */
function toPublicAnnotation(row: typeof annotations.$inferSelect): Annotation {
  return annotationSchema.parse({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

// Una anotación ajena responde lo mismo que una inexistente, para no revelar que existe.
const annotationNotFound = () => new HttpError(404, 'No encontramos esa anotación');

function parseChanges(type: AnnotationType, body: unknown) {
  if (type === 'highlight') return parseBody(updateHighlightSchema, body);
  if (type === 'page_note') return parseBody(updatePageNoteSchema, body);
  throw new HttpError(400, 'Un marcador no se puede editar');
}

/** Va en la raíz de la app: sus rutas empiezan con `/books` y con `/annotations`. */
export function createAnnotationsRouter({ db, requireAuth }: AnnotationsRouterOptions) {
  const router = Router();

  function isOwnAnnotation(userId: string, annotationId: string) {
    if (!z.uuid().safeParse(annotationId).success) throw annotationNotFound();
    const ownBooks = db.select({ id: books.id }).from(books).where(eq(books.userId, userId));
    return and(eq(annotations.id, annotationId), inArray(annotations.bookId, ownBooks));
  }

  router.use(['/books/:id/annotations', '/annotations'], requireAuth);

  router.get('/books/:id/annotations', async (req, res) => {
    const [book] = await db
      .select({ id: books.id })
      .from(books)
      .where(isOwnBook(getUserId(res), req.params.id));
    if (!book) throw bookNotFound();

    const { type, color } = parseBody(annotationFiltersSchema, req.query);
    const rows = await db
      .select()
      .from(annotations)
      .where(
        and(
          eq(annotations.bookId, book.id),
          type && eq(annotations.type, type),
          color && eq(annotations.color, color),
        ),
      )
      .orderBy(asc(annotations.page), asc(annotations.createdAt), asc(annotations.id));
    res.set('Cache-Control', 'no-store').json(rows.map(toPublicAnnotation));
  });

  router.post('/books/:id/annotations', async (req, res) => {
    const { row, isNew } = await db.transaction(async (tx) => {
      // Con el bloqueo, el libro no se puede borrar hasta que se guarde la anotación.
      const [book] = await tx
        .select({ id: books.id, pageCount: books.pageCount, hasText: books.hasText })
        .from(books)
        .where(isOwnBook(getUserId(res), req.params.id))
        .for('key share');
      if (!book) throw bookNotFound();

      const input = parseBody(
        createAnnotationSchema.refine(({ page }) => page <= book.pageCount, {
          error: 'El libro no tiene esa página',
          path: ['page'],
        }),
        req.body,
      );
      if (input.type === 'highlight' && !book.hasText) {
        throw new HttpError(400, 'Este PDF no tiene texto para subrayar');
      }

      const [created] = await tx
        .insert(annotations)
        .values({ ...input, bookId: book.id })
        .onConflictDoNothing()
        .returning();
      if (created) return { row: created, isNew: true };

      // Ya se había guardado, o la página ya tiene un marcador: vale lo que hay.
      const isSameBookmark = and(
        eq(annotations.type, 'bookmark'),
        eq(annotations.page, input.page),
      );
      const [existing] = await tx
        .select()
        .from(annotations)
        .where(
          and(
            eq(annotations.bookId, book.id),
            or(
              eq(annotations.id, input.id),
              input.type === 'bookmark' ? isSameBookmark : undefined,
            ),
          ),
        );
      if (!existing) throw new HttpError(409, 'No pudimos guardar la anotación. Probá de nuevo.');
      return { row: existing, isNew: false };
    });

    res.status(isNew ? 201 : 200).json(toPublicAnnotation(row));
  });

  router.patch('/annotations/:id', async (req, res) => {
    const isOwn = isOwnAnnotation(getUserId(res), req.params.id);
    const [current] = await db.select({ type: annotations.type }).from(annotations).where(isOwn);
    if (!current) throw annotationNotFound();

    const [updated] = await db
      .update(annotations)
      .set({ ...parseChanges(current.type, req.body), updatedAt: new Date() })
      .where(isOwn)
      .returning();
    if (!updated) throw annotationNotFound();

    res.json(toPublicAnnotation(updated));
  });

  router.delete('/annotations/:id', async (req, res) => {
    const deleted = await db
      .delete(annotations)
      .where(isOwnAnnotation(getUserId(res), req.params.id))
      .returning({ id: annotations.id });
    if (deleted.length === 0) throw annotationNotFound();

    res.status(204).end();
  });

  return router;
}
