import type { RequestHandler, Response } from 'express';
import { HttpError } from '../http-error';
import type { AccessTokens } from './access-token';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- así se extienden los tipos de Express
  namespace Express {
    interface Locals {
      userId?: string;
    }
  }
}

export function unauthorized() {
  return new HttpError(401, 'Tenés que iniciar sesión');
}

/** Exige un access token válido. Después, `getUserId(res)` devuelve el usuario de la petición. */
export function createRequireAuth(accessTokens: AccessTokens): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const userId = token ? await accessTokens.verify(token) : null;
    if (!userId) throw unauthorized();

    res.locals.userId = userId;
    next();
  };
}

export function getUserId(res: Response) {
  const { userId } = res.locals;
  if (!userId) throw new Error('Esta ruta necesita el middleware requireAuth');
  return userId;
}
