import type { ApiError } from '@pdfbook/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: ApiError['fields'],
  ) {
    super(message);
  }
}

export function parseBody<Schema extends z.ZodObject>(schema: Schema, body: unknown) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;

  const { fieldErrors } = z.flattenError(result.error) as { fieldErrors: ApiError['fields'] };
  throw new HttpError(400, 'Revisá los datos ingresados', fieldErrors);
}

export const notFoundHandler: RequestHandler = () => {
  throw new HttpError(404, 'No encontrado');
};

/** Express marca con `status` 4xx los errores de la petición, por ejemplo un JSON mal formado. */
function isBadRequest(error: unknown): error is { status: number } {
  if (typeof error !== 'object' || error === null || !('status' in error)) return false;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500;
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  let status = 500;
  let body: ApiError = { message: 'Ocurrió un error inesperado' };
  if (error instanceof HttpError) {
    status = error.status;
    body = { message: error.message, fields: error.fields };
  } else if (isBadRequest(error)) {
    status = error.status;
    body = { message: 'La petición no es válida' };
  } else {
    console.error(error);
  }
  res.status(status).json(body);
};
