import type { PDFDocumentProxy } from "pdfjs-dist";

/**
 * Caracteres (sin contar espacios) que tiene que sumar la muestra para considerar que el
 * PDF tiene texto. Un escaneado sin OCR suele traer 0, o apenas un número de página o una
 * marca de agua del escáner ("Scanned by CamScanner" son 18); una sola página con texto
 * real pasa holgada los 50.
 */
export const MIN_TEXT_CHARS = 50;

const FIRST_PAGES = 3;
const MIDDLE_PAGES = 2;

/**
 * Páginas a revisar (numeradas desde 1): las primeras 3 y 2 del medio, sin repetir.
 * Las primeras solas no alcanzan: muchos libros abren con una tapa escaneada.
 */
export function textSamplePages(pageCount: number): number[] {
  const middle = Math.ceil(pageCount / 2);
  const pages = new Set<number>();
  for (let page = 1; page <= Math.min(FIRST_PAGES, pageCount); page++) pages.add(page);
  for (let page = middle; page < middle + MIDDLE_PAGES && page <= pageCount; page++) {
    pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}

/** Caracteres de una página que no son espacios */
async function countPageChars(doc: PDFDocumentProxy, pageNumber: number): Promise<number> {
  const page = await doc.getPage(pageNumber);
  try {
    const content = await page.getTextContent();
    let chars = 0;
    for (const item of content.items) {
      if ("str" in item) chars += item.str.replace(/\s+/g, "").length;
    }
    return chars;
  } finally {
    page.cleanup();
  }
}

/** Si el PDF tiene texto seleccionable (si no, no se puede subrayar) */
export async function detectText(doc: PDFDocumentProxy): Promise<boolean> {
  let chars = 0;
  for (const pageNumber of textSamplePages(doc.numPages)) {
    try {
      chars += await countPageChars(doc, pageNumber);
    } catch {
      // Una página que no se puede leer cuenta como sin texto
    }
    if (chars >= MIN_TEXT_CHARS) return true;
  }
  return false;
}
