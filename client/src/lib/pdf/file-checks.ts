import { MAX_UPLOAD_BYTES } from "@pdfbook/shared";
import { PdfAnalysisError } from "./errors";

// Chequeos baratos que no necesitan PDF.js: mismo criterio que el server

const PDF_SIGNATURE = "%PDF-";

export function checkFileSize(size: number): void {
  if (size > MAX_UPLOAD_BYTES) throw new PdfAnalysisError("TOO_LARGE");
  if (size === 0) throw new PdfAnalysisError("NOT_A_PDF");
}

/** Los primeros bytes son la firma "%PDF-" */
export function hasPdfSignature(start: Uint8Array): boolean {
  if (start.length < PDF_SIGNATURE.length) return false;
  return [...PDF_SIGNATURE].every((char, i) => start[i] === char.charCodeAt(0));
}

/** Rechaza archivos demasiado grandes, vacíos o sin la firma de PDF (lee solo 5 bytes) */
export async function checkFile(file: Blob): Promise<void> {
  checkFileSize(file.size);
  const start = new Uint8Array(await file.slice(0, PDF_SIGNATURE.length).arrayBuffer());
  if (!hasPdfSignature(start)) throw new PdfAnalysisError("NOT_A_PDF");
}
