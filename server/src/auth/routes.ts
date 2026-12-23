import { loginSchema, registerSchema, type Session, type User } from '@pdfbook/shared';
import { eq, sql } from 'drizzle-orm';
import { Router, type CookieOptions, type RequestHandler, type Response } from 'express';
import type { Database } from '../db/client';
import { users } from '../db/schema';
import { HttpError, parseBody } from '../http-error';
import type { AccessTokens } from './access-token';
import { hashPassword, verifyPassword } from './passwords';
import {
  createRefreshToken,
  deleteRefreshToken,
  REFRESH_TOKEN_DURATION_MS,
  renewRefreshToken,
} from './refresh-token';
import { getUserId, unauthorized } from './require-auth';

const REFRESH_COOKIE = 'refresh_token';

interface AuthRouterOptions {
  db: Database;
  accessTokens: AccessTokens;
  requireAuth: RequestHandler;
  secureCookies: boolean;
}

function toPublicUser({ id, name, email }: User): User {
  return { id, name, email };
}

export function createAuthRouter({
  db,
  accessTokens,
  requireAuth,
  secureCookies,
}: AuthRouterOptions) {
  const router = Router();
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: secureCookies,
    path: '/',
  };

  async function createSession(user: User): Promise<Session> {
    return { accessToken: await accessTokens.sign(user.id), user: toPublicUser(user) };
  }

  function setRefreshCookie(res: Response, token: string) {
    res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge: REFRESH_TOKEN_DURATION_MS });
  }

  async function startSession(res: Response, user: User) {
    const session = await createSession(user);
    setRefreshCookie(res, await createRefreshToken(db, user.id));
    return session;
  }

  function readRefreshToken(cookies: Record<string, unknown>) {
    const token = cookies[REFRESH_COOKIE];
    return typeof token === 'string' ? token : undefined;
  }

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', async (req, res) => {
    const { name, email, password } = parseBody(registerSchema, req.body);
    const passwordHash = await hashPassword(password);

    const [user] = await db
      .insert(users)
      .values({ name, email, passwordHash })
      .onConflictDoNothing()
      .returning();
    if (!user) throw new HttpError(409, 'Ya existe una cuenta con ese email');

    res.status(201).json(await startSession(res, user));
  });

  router.post('/login', async (req, res) => {
    const { email, password } = parseBody(loginSchema, req.body);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, email));
    const isValid = await verifyPassword(user?.passwordHash, password);
    if (!user || !isValid) throw new HttpError(401, 'El email o la contraseña no son correctos');

    res.json(await startSession(res, user));
  });

  router.post('/refresh', async (req, res) => {
    const token = readRefreshToken(req.cookies);
    const user = token ? await renewRefreshToken(db, token) : undefined;
    if (!token || !user) throw unauthorized();

    const session = await createSession(user);
    setRefreshCookie(res, token);
    res.json(session);
  });

  router.post('/logout', async (req, res) => {
    const token = readRefreshToken(req.cookies);
    if (token) await deleteRefreshToken(db, token);

    res.clearCookie(REFRESH_COOKIE, cookieOptions).status(204).end();
  });

  router.get('/me', requireAuth, async (_req, res) => {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, getUserId(res)));
    if (!user) throw unauthorized();

    res.json(toPublicUser(user));
  });

  return router;
}
