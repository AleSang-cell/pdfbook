import type { ApiErrorCode, DuplicateBookDetails, ValidationErrorDetails } from "@pdfbook/shared";

/** Error con status HTTP y código de API; lo convierte en respuesta el manejador central */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: ValidationErrorDetails | DuplicateBookDetails,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const unauthorized = () =>
  new HttpError(401, "UNAUTHORIZED", "Tenés que iniciar sesión para continuar");

export const invalidRefreshToken = () =>
  new HttpError(401, "INVALID_REFRESH_TOKEN", "Tu sesión expiró. Volvé a iniciar sesión");

export const notFound = (message = "No se encontró lo que buscabas") =>
  new HttpError(404, "NOT_FOUND", message);

/** 400 con errores por campo, con el mismo formato que los de zod */
export const validationError = (details: ValidationErrorDetails) =>
  new HttpError(400, "VALIDATION_ERROR", "Revisá los datos ingresados", details);
