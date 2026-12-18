import type { DuplicateBookDetails } from "./books.js";

export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "EMAIL_TAKEN",
  "INVALID_CREDENTIALS",
  "UNAUTHORIZED",
  "INVALID_REFRESH_TOKEN",
  "TOO_MANY_REQUESTS",
  "NOT_FOUND",
  // Libros y etiquetas
  "DUPLICATE_BOOK",
  "FILE_TOO_LARGE",
  "INVALID_FILE_TYPE",
  "TAG_NAME_TAKEN",
  "INTERNAL_ERROR",
  // Solo lo genera el client, cuando no hay respuesta del server
  "NETWORK_ERROR",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Errores de validación por campo: { email: ["El email no es válido"] } */
export type ValidationErrorDetails = Record<string, string[]>;

/** Formato de todas las respuestas de error de la API */
export type ApiError = {
  error:
    | {
        code: "DUPLICATE_BOOK";
        /** En español, para mostrar en la UI */
        message: string;
        details: DuplicateBookDetails;
      }
    | {
        code: Exclude<ApiErrorCode, "DUPLICATE_BOOK">;
        /** En español, para mostrar en la UI */
        message: string;
        details?: ValidationErrorDetails;
      };
};
