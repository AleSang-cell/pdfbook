import type { NextFunction, Request, Response } from "express";
import { unauthorized } from "../lib/http-error.js";
import { verifyAccessToken } from "../services/tokens.js";

declare module "express-serve-static-core" {
  interface Request {
    /** Id del usuario del access token; lo completa requireAuth */
    userId?: string;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.get("authorization");
  const match = header?.match(/^Bearer (\S+)$/i);
  const userId = match?.[1] ? await verifyAccessToken(match[1]) : null;
  if (!userId) throw unauthorized();

  req.userId = userId;
  next();
}

/** Para usar en handlers que van detrás de requireAuth */
export function getUserId(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
