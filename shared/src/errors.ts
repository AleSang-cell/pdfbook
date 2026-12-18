export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "EMAIL_TAKEN",
  "INVALID_CREDENTIALS",
  "UNAUTHORIZED",
  "INVALID_REFRESH_TOKEN",
  "TOO_MANY_REQUESTS",
  "NOT_FOUND",
  "INTERNAL_ERROR",
  // Solo lo genera el client, cuando no hay respuesta del server
  "NETWORK_ERROR",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Errores de validación por campo: { email: ["El email no es válido"] } */
export type ValidationErrorDetails = Record<string, string[]>;

/** Formato de todas las respuestas de error de la API */
export type ApiError = {
  error: {
    code: ApiErrorCode;
    /** En español, para mostrar en la UI */
    message: string;
    details?: ValidationErrorDetails;
  };
};
