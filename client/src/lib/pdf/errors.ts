import { MAX_UPLOAD_BYTES } from "@pdfbook/shared";

export type PdfAnalysisErrorCode =
  "TOO_LARGE" | "NOT_A_PDF" | "ENCRYPTED" | "CORRUPT" | "COVER_FAILED";

const MB = 1024 * 1024;

// TOO_LARGE y NOT_A_PDF usan el mismo texto que el server (FILE_TOO_LARGE / INVALID_FILE_TYPE)
const MESSAGES: Record<PdfAnalysisErrorCode, string> = {
  TOO_LARGE: `El PDF puede pesar hasta ${MAX_UPLOAD_BYTES / MB} MB`,
  NOT_A_PDF: "El archivo no es un PDF",
  ENCRYPTED: "El PDF está protegido con contraseña y no se puede subir",
  CORRUPT: "El PDF está dañado y no se puede abrir",
  COVER_FAILED: "No se pudo generar la portada del libro",
};

/** Error del análisis del PDF, con un mensaje listo para mostrar */
export class PdfAnalysisError extends Error {
  override readonly name = "PdfAnalysisError";
  readonly code: PdfAnalysisErrorCode;

  constructor(code: PdfAnalysisErrorCode, options?: ErrorOptions) {
    super(MESSAGES[code], options);
    this.code = code;
  }
}

/** El error con el que se rechaza el análisis si se cancela con el AbortSignal */
export const abortError = () => new DOMException("Se canceló el análisis del PDF", "AbortError");
