import type { ApiErrorCode } from "@pdfbook/shared";

/** Error con status HTTP y código de API; lo convierte en respuesta el manejador central */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const unauthorized = () =>
  new HttpError(401, "UNAUTHORIZED", "Tenés que iniciar sesión para continuar");

export const invalidRefreshToken = () =>
  new HttpError(401, "INVALID_REFRESH_TOKEN", "Tu sesión expiró. Volvé a iniciar sesión");
