import type { ApiError } from "@pdfbook/shared";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const body: ApiError = {
  error: {
    code: "TOO_MANY_REQUESTS",
    message: "Demasiados intentos. Esperá unos minutos y volvé a probar",
  },
};

/** AUTH_RATE_LIMIT_MAX intentos (10 por defecto) cada 15 minutos por IP. Cada llamada crea un contador independiente */
export const authRateLimit = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(body);
    },
  });
