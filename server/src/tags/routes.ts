import { createTagSchema } from '@pdfbook/shared';
import { and, eq, sql } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { getUserId } from '../auth/require-auth';
import type { Database } from '../db/client';
import { tags } from '../db/schema';
import { HttpError, parseBody } from '../http-error';
import { sortTags } from './book-tags';

interface TagsRouterOptions {
  db: Database;
  requireAuth: RequestHandler;
}

const PUBLIC_COLUMNS = { id: tags.id, name: tags.name };

export function createTagsRouter({ db, requireAuth }: TagsRouterOptions) {
  const router = Router();

  router.use(requireAuth);

  router.get('/', async (_req, res) => {
    const rows = await db
      .select(PUBLIC_COLUMNS)
      .from(tags)
      .where(eq(tags.userId, getUserId(res)));
    res.set('Cache-Control', 'no-store').json(sortTags(rows));
  });

  /** Si ya existe, aunque sea con otras mayúsculas, devuelve la que hay. */
  router.post('/', async (req, res) => {
    const userId = getUserId(res);
    const { name } = parseBody(createTagSchema, req.body);

    const [created] = await db
      .insert(tags)
      .values({ userId, name })
      .onConflictDoNothing()
      .returning(PUBLIC_COLUMNS);
    if (created) {
      res.status(201).json(created);
      return;
    }

    const [existing] = await db
      .select(PUBLIC_COLUMNS)
      .from(tags)
      .where(and(eq(tags.userId, userId), eq(sql`lower(${tags.name})`, sql`lower(${name})`)));
    // Se borró justo en el medio.
    if (!existing) throw new HttpError(409, 'No pudimos guardar la etiqueta. Probá de nuevo.');
    res.json(existing);
  });

  /** Los libros que la tenían quedan sin ella. */
  router.delete('/:id', async (req, res) => {
    const { id } = req.params;
    // Una ajena responde lo mismo que una inexistente, para no revelar que existe.
    const notFound = () => new HttpError(404, 'No encontramos esa etiqueta');
    if (!z.uuid().safeParse(id).success) throw notFound();

    const deleted = await db
      .delete(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, getUserId(res))))
      .returning({ id: tags.id });
    if (deleted.length === 0) throw notFound();
    res.status(204).end();
  });

  return router;
}
