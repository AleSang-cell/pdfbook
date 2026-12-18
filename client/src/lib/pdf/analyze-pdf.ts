import type { BookUploadMeta } from "@pdfbook/shared";
import { renderCover } from "./cover";
import { abortError } from "./errors";
import { checkFile } from "./file-checks";
import { withPdfDocument } from "./load-document";
import { readMetadata } from "./metadata";
import { loadPdf } from "./pdfjs";
import { detectText } from "./text-detection";

export type PdfAnalysis = {
  meta: BookUploadMeta;
  /** Portada WebP de la página 1 */
  cover: Blob;
};

function throwIfAborted(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw abortError();
}

/**
 * Procesa el PDF en el navegador antes de subirlo: lo que pide POST /books (meta + portada).
 * Rechaza con PdfAnalysisError (con un mensaje listo para mostrar) o, si se cancela, con
 * un DOMException AbortError.
 */
export async function analyzePdf(
  file: File,
  options: { signal?: AbortSignal } = {},
): Promise<PdfAnalysis> {
  const { signal } = options;
  throwIfAborted(signal);
  await checkFile(file);
  throwIfAborted(signal);
  const data = new Uint8Array(await file.arrayBuffer());
  throwIfAborted(signal);

  return withPdfDocument(loadPdf(data), signal, async (doc) => {
    const { title, author } = await readMetadata(doc, file.name);
    throwIfAborted(signal);
    const hasText = await detectText(doc);
    throwIfAborted(signal);
    const cover = await renderCover(doc);
    return {
      meta: { title, author, pageCount: doc.numPages, hasText, tagIds: [] },
      cover,
    };
  });
}
