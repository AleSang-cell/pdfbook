import { MAX_PDF_SIZE, type Book } from '@pdfbook/shared';
import type { PdfAnalysis } from '../pdf/analyze-pdf';
import { RejectedFileError } from '../pdf/rejected-file-error';

interface PrepareUploadOptions {
  /** Pide la lista al servidor: la que está en pantalla puede estar desactualizada. */
  fetchBooks: () => Promise<Book[]>;
  signal: AbortSignal;
}

async function hashData(data: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Revisa y analiza el archivo antes de subirlo. Falla con `RejectedFileError` si no sirve. */
export async function prepareUpload(
  file: File,
  { fetchBooks, signal }: PrepareUploadOptions,
): Promise<PdfAnalysis> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    throw new RejectedFileError('El archivo no es un PDF.');
  }
  // Antes de leerlo, para no cargar en memoria un archivo enorme.
  if (file.size > MAX_PDF_SIZE) {
    throw new RejectedFileError(`El PDF supera el máximo de ${MAX_PDF_SIZE / 1024 / 1024} MB.`);
  }

  const data = await file.arrayBuffer().catch(() => {
    throw new RejectedFileError('No pudimos leer el archivo. Fijate que siga en su lugar.');
  });
  signal.throwIfAborted();

  const fileHash = await hashData(data);
  const duplicate = (await fetchBooks()).find((book) => book.fileHash === fileHash);
  if (duplicate) {
    throw new RejectedFileError(`Ese libro ya está en tu biblioteca: «${duplicate.title}».`);
  }

  // PDF.js pesa bastante: se descarga recién cuando hace falta.
  const { analyzePdf } = await import('../pdf/analyze-pdf');
  return analyzePdf(data, file.name, signal);
}
