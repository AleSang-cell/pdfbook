import { COVER_MAX_BYTES, COVER_MIME_TYPE } from "@pdfbook/shared";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfAnalysisError } from "./errors";

// renderCover no tiene tests automáticos: necesita un canvas real y los tests del client
// corren en Node. Se prueba a mano en la parte 2.4 (pantalla de subida).

export const COVER_WIDTH = 400;
export const COVER_MAX_HEIGHT = 800;
/** Calidad WebP: se baja de a un paso si la portada no entra en COVER_MAX_BYTES */
export const COVER_QUALITIES = [0.82, 0.7, 0.55] as const;

/** Escala y tamaño en px de la portada: 400 de ancho, salvo que el alto pase de 800 */
export function coverSize(pageWidth: number, pageHeight: number) {
  const scale = Math.min(COVER_WIDTH / pageWidth, COVER_MAX_HEIGHT / pageHeight);
  return {
    scale,
    width: Math.max(1, Math.round(pageWidth * scale)),
    height: Math.max(1, Math.round(pageHeight * scale)),
  };
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, COVER_MIME_TYPE, quality));

/** Portada WebP a partir de la página 1 */
export async function renderCover(doc: PDFDocumentProxy): Promise<Blob> {
  const canvas = document.createElement("canvas");
  try {
    const page = await doc.getPage(1);
    try {
      // getViewport ya aplica la rotación de la página
      const base = page.getViewport({ scale: 1 });
      const { scale, width, height } = coverSize(base.width, base.height);
      canvas.width = width;
      canvas.height = height;

      // Fondo blanco: hay PDFs con la página transparente, que en WebP quedaría negra o vacía
      const context = canvas.getContext("2d");
      if (!context) throw new Error("El navegador no dio un contexto 2D");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);

      const viewport = page.getViewport({ scale });
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    } finally {
      page.cleanup();
    }

    for (const quality of COVER_QUALITIES) {
      const blob = await toBlob(canvas, quality);
      // Un navegador que no codifica WebP devuelve PNG en su lugar
      if (!blob || blob.type !== COVER_MIME_TYPE) break;
      if (blob.size <= COVER_MAX_BYTES) return blob;
    }
    throw new PdfAnalysisError("COVER_FAILED");
  } catch (error) {
    if (error instanceof PdfAnalysisError) throw error;
    throw new PdfAnalysisError("COVER_FAILED", { cause: error });
  } finally {
    // Libera la memoria del canvas sin esperar al recolector de basura
    canvas.width = 0;
    canvas.height = 0;
  }
}
