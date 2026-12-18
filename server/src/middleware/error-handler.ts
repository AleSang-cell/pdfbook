import type {
  ApiError,
  ApiErrorCode,
  DuplicateBookDetails,
  ValidationErrorDetails,
} from "@pdfbook/shared";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";

function send(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: ValidationErrorDetails | DuplicateBookDetails,
) {
  // HttpError no ata cada código a su tipo de details: el cast queda acá, en un solo lugar
  const body = { error: details ? { code, message, details } : { code, message } } as ApiError;
  res.status(status).json(body);
}

/** Errores 4xx de body-parser (JSON mal formado, body demasiado grande, etc.) */
function isClientHttpError(error: unknown): error is { status: number } {
  if (typeof error !== "object" || error === null || !("status" in error)) return false;
  const { status } = error;
  return typeof status === "number" && status >= 400 && status < 500;
}

export function notFoundHandler(_req: Request, res: Response) {
  send(res, 404, "NOT_FOUND", "No existe esa ruta");
}

// Express reconoce el manejador de errores por tener 4 parámetros
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof HttpError) {
    return send(res, error.status, error.code, error.message, error.details);
  }
  if (error instanceof z.ZodError) {
    // Errores agrupados por campo; los que no son de un campo (ej. body que no es objeto)
    // van en el mensaje general
    const details: ValidationErrorDetails = {};
    let formError: string | undefined;
    for (const issue of error.issues) {
      const field = issue.path[0];
      if (field === undefined) formError ??= issue.message;
      else (details[String(field)] ??= []).push(issue.message);
    }
    return send(res, 400, "VALIDATION_ERROR", formError ?? "Revisá los datos ingresados", details);
  }
  if (isClientHttpError(error)) {
    return send(res, error.status, "BAD_REQUEST", "La solicitud no es válida");
  }

  console.error("Error no manejado:", error);
  send(res, 500, "INTERNAL_ERROR", "Ocurrió un error inesperado. Probá de nuevo más tarde");
}
