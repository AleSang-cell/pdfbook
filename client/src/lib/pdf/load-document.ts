import type { PDFDocumentProxy } from "pdfjs-dist";
import { abortError, PdfAnalysisError } from "./errors";

/** Lo que se usa del PDFDocumentLoadingTask de PDF.js (así los tests pueden simularlo) */
export type PdfLoadingTask = {
  promise: Promise<PDFDocumentProxy>;
  destroy(): Promise<void>;
};

/**
 * Error de carga de PDF.js → error del análisis. Se compara por nombre y no con instanceof
 * para no depender de qué build de PDF.js lo lanzó (los tests usan la legacy).
 */
export function toLoadError(error: unknown): PdfAnalysisError {
  const name = error instanceof Error || isNamed(error) ? error.name : undefined;
  return new PdfAnalysisError(name === "PasswordException" ? "ENCRYPTED" : "CORRUPT", {
    cause: error,
  });
}

const isNamed = (value: unknown): value is { name: string } =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { name?: unknown }).name === "string";

/**
 * Espera el documento de `task`, se lo pasa a `work` y, pase lo que pase, destruye la tarea:
 * destroy() del loadingTask también destruye el documento y cierra el worker, y así no
 * queda en memoria un PDF de 100 MB.
 *
 * Si `signal` se aborta, se destruye en el momento (cancela lo que esté haciendo PDF.js) y
 * se rechaza con AbortError.
 */
export async function withPdfDocument<T>(
  task: PdfLoadingTask,
  signal: AbortSignal | undefined,
  work: (doc: PDFDocumentProxy) => Promise<T>,
): Promise<T> {
  const onAbort = () => void task.destroy().catch(() => undefined);
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    if (signal?.aborted) throw abortError();

    let doc: PDFDocumentProxy;
    try {
      doc = await task.promise;
    } catch (error) {
      throw signal?.aborted ? abortError() : toLoadError(error);
    }

    const result = await work(doc);
    if (signal?.aborted) throw abortError();
    return result;
  } catch (error) {
    // Lo que falle después de abortar es consecuencia del destroy: lo que importa es la cancelación
    throw signal?.aborted ? abortError() : error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await task.destroy().catch(() => undefined);
  }
}
