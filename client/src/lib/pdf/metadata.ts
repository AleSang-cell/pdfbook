import { AUTHOR_MAX, TITLE_MAX } from "@pdfbook/shared";
import type { PDFDocumentProxy } from "pdfjs-dist";

/** Título para cuando ni los metadatos ni el nombre del archivo sirven */
export const FALLBACK_TITLE = "Sin título";

/** Prefijos que agregan las herramientas al exportar: "Microsoft Word - Tesis.docx" */
const TOOL_PREFIX = /^microsoft\s+(?:office\s+)?(?:word|powerpoint|excel|visio|publisher)\s*-\s*/i;

/** Extensiones de archivo que quedan pegadas al título: "Tesis final.docx" */
const FILE_EXTENSION = /\.(?:pdf|docx?|odt|rtf|pptx?|odp|xlsx?|ods|txt|tex|md|html?)$/i;

/** Títulos genéricos que ponen los programas cuando el autor no completa nada */
const PLACEHOLDER_TITLE =
  /^(?:untitled|sin\s+t[ií]tulo|t[ií]tulo|title|document|documento|new\s+document|nuevo\s+documento|presentation|presentaci[oó]n)(?:\s*-?\s*\d+)?$/i;

const LETTER = /\p{L}/gu;

/**
 * Espacios "raros" a uno solo: saltos de línea, tabs, NBSP, espacios de ancho cero
 * y caracteres de control que a veces vienen en los metadatos.
 */
export function normalizeSpaces(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/[\p{Cc}\p{Zs}\p{Zl}\p{Zp}\s]+/gu, " ")
    .trim();
}

/** Corta a `max` unidades UTF-16 (lo que mide el server) sin partir un emoji ni dejar espacio al final */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

/** Un título que no sirve: genérico, o con menos de 2 letras (solo números o símbolos) */
export function isJunkTitle(title: string): boolean {
  if (PLACEHOLDER_TITLE.test(title)) return true;
  return (title.match(LETTER)?.length ?? 0) < 2;
}

/** Limpia un título de los metadatos. Devuelve null si no queda nada que sirva */
export function cleanTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let title = normalizeSpaces(raw).replace(TOOL_PREFIX, "");
  // "Apunte.docx.pdf" tiene dos
  while (FILE_EXTENSION.test(title)) title = title.replace(FILE_EXTENSION, "").trimEnd();
  title = truncate(title.trim(), TITLE_MAX);
  return title && !isJunkTitle(title) ? title : null;
}

/** "Cien_anos-de-soledad.pdf" → "Cien anos de soledad" */
export function titleFromFileName(fileName: string): string {
  const title = normalizeSpaces(fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " "));
  return truncate(title, TITLE_MAX) || FALLBACK_TITLE;
}

/** Autor normalizado, o null si viene vacío */
export function cleanAuthor(raw: string | readonly string[] | null | undefined): string | null {
  if (!raw) return null;
  const parts = (typeof raw === "string" ? [raw] : raw).map(normalizeSpaces).filter(Boolean);
  return truncate(parts.join(", "), AUTHOR_MAX) || null;
}

const asString = (value: unknown) => (typeof value === "string" ? value : null);

/** dc:creator viene como lista de nombres; el resto, como texto */
const asStringOrList = (value: unknown) =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : asString(value);

export type PdfMetadata = { title: string; author: string | null };

/**
 * Título y autor del libro. Primero el diccionario Info del PDF y, si no hay, el XMP
 * (dc:title / dc:creator). Si no queda un título que sirva, sale del nombre del archivo.
 */
export async function readMetadata(doc: PDFDocumentProxy, fileName: string): Promise<PdfMetadata> {
  let info: Record<string, unknown> = {};
  let xmp: { get(name: string): unknown } | null = null;
  try {
    const result = await doc.getMetadata();
    info = result.info as Record<string, unknown>;
    // pdfjs lo tipa como Metadata, pero es null si el PDF no tiene XMP
    xmp = (result.metadata as typeof result.metadata | null) ?? null;
  } catch {
    // Metadatos ilegibles: no impiden subir el libro, se usa el nombre del archivo
  }

  const title =
    cleanTitle(asString(info.Title)) ??
    cleanTitle(asString(xmp?.get("dc:title"))) ??
    titleFromFileName(fileName);
  const author =
    cleanAuthor(asString(info.Author)) ?? cleanAuthor(asStringOrList(xmp?.get("dc:creator")));

  return { title, author };
}
