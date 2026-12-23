import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '@pdfbook/shared';
import { eq } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { getUserId } from '../auth/require-auth';
import type { Database } from '../db/client';
import { userSettings } from '../db/schema';
import { parseBody } from '../http-error';

interface SettingsRouterOptions {
  db: Database;
  requireAuth: RequestHandler;
}

export function createSettingsRouter({ db, requireAuth }: SettingsRouterOptions) {
  const router = Router();

  router.use(requireAuth);

  router.get('/', async (_req, res) => {
    const [row] = await db
      .select({
        theme: userSettings.theme,
        zoom: userSettings.zoom,
        lastColor: userSettings.lastColor,
      })
      .from(userSettings)
      .where(eq(userSettings.userId, getUserId(res)));
    // La fila se crea recién cuando se cambia algo.
    const settings: Settings = row ?? DEFAULT_SETTINGS;
    res.set('Cache-Control', 'no-store').json(settings);
  });

  router.put('/', async (req, res) => {
    const settings = parseBody(settingsSchema, req.body);
    await db
      .insert(userSettings)
      .values({ userId: getUserId(res), ...settings })
      .onConflictDoUpdate({ target: userSettings.userId, set: settings });
    res.status(204).end();
  });

  return router;
}
