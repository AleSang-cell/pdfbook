import type { ApiError } from "@pdfbook/shared";
import { rateLimit } from "express-rate-limit";

const body: ApiError = {
  error: {
    code: "TOO_MANY_REQUESTS",
    message: "Demasiados intentos. Esperá unos minutos y volvé a probar",
  },
};

/** 10 intentos cada 15 minutos por IP. Cada llamada crea un contador independiente */
export const authRateLimit = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(body);
    },
  });
