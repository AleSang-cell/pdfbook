import { loginSchema, registerSchema, type AuthResponse } from "@pdfbook/shared";
import { Router, type CookieOptions, type Response } from "express";
import { env } from "../config/env.js";
import { invalidRefreshToken, unauthorized } from "../lib/http-error.js";
import { authRateLimit } from "../middleware/rate-limit.js";
import { getUserId, requireAuth } from "../middleware/require-auth.js";
import * as authService from "../services/auth.js";
import type { Session } from "../services/auth.js";

export const authRouter = Router();

const REFRESH_COOKIE = "refresh_token";

// path "/" porque el navegador ve /api/auth/... (proxy de Vite), no /auth/...
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: env.NODE_ENV === "production",
  path: "/",
};

function sendSession(res: Response, status: number, { refreshToken, ...body }: Session) {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
  const response: AuthResponse = body;
  res.status(status).json(response);
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}

function readRefreshCookie(cookies: unknown): string | null {
  if (typeof cookies !== "object" || cookies === null) return null;
  const value: unknown = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : null;
}

authRouter.post("/register", authRateLimit(), async (req, res) => {
  const input = registerSchema.parse(req.body);
  sendSession(res, 201, await authService.register(input));
});

authRouter.post("/login", authRateLimit(), async (req, res) => {
  const input = loginSchema.parse(req.body);
  sendSession(res, 200, await authService.login(input));
});

authRouter.post("/refresh", async (req, res) => {
  const token = readRefreshCookie(req.cookies);
  try {
    if (!token) throw invalidRefreshToken();
    sendSession(res, 200, await authService.refresh(token));
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
});

authRouter.post("/logout", async (req, res) => {
  const token = readRefreshCookie(req.cookies);
  if (token) await authService.logout(token);
  clearRefreshCookie(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await authService.getPublicUser(getUserId(req));
  if (!user) throw unauthorized();
  res.json(user);
});
