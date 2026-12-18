import type { Book, Tag } from "@pdfbook/shared";

/* Funciones puras de la vista de la biblioteca: progreso, filtro de la URL y foco */

export type ReadingProgress =
  | { started: false }
  | {
      started: true;
      page: number;
      pageCount: number;
      /** 0 a 1 */
      fraction: number;
      /** "Pág. 34 de 210" */
      label: string;
    };

const pageFormat = new Intl.NumberFormat("es-AR");

/** Progreso de lectura de una tarjeta. Sin lastReadAt, el libro nunca se abrió */
export function readingProgress(
  book: Pick<Book, "lastReadAt" | "lastPage" | "pageCount">,
): ReadingProgress {
  if (book.lastReadAt === null) return { started: false };
  const pageCount = Math.max(1, book.pageCount);
  const page = Math.min(pageCount, Math.max(1, Math.floor(book.lastPage)));
  return {
    started: true,
    page,
    pageCount,
    fraction: page / pageCount,
    label: `Pág. ${pageFormat.format(page)} de ${pageFormat.format(pageCount)}`,
  };
}

export const TAG_PARAM = "tag";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TagFilter = {
  /** La etiqueta por la que se filtra, o null para ver todos */
  tagId: string | null;
  /** El parámetro ?tag= no sirve y hay que sacarlo de la URL */
  clean: boolean;
};

/**
 * Lee el ?tag= de la URL. Mientras las etiquetas no están cargadas (null) se confía en un id
 * con forma de UUID; cuando llegan, un id que no es de ninguna etiqueta del usuario se ignora.
 */
export function readTagFilter(raw: string | null, tags: readonly Tag[] | null): TagFilter {
  if (raw === null) return { tagId: null, clean: false };
  if (!UUID.test(raw)) return { tagId: null, clean: true };
  const tagId = raw.toLowerCase();
  if (tags !== null && !tags.some((tag) => tag.id === tagId)) return { tagId: null, clean: true };
  return { tagId, clean: false };
}

export type FocusTarget = { kind: "book"; bookId: string } | { kind: "upload" };

/**
 * A dónde va el foco cuando una tarjeta se va de la grilla: a la siguiente, si no hay a la
 * anterior, y si la grilla queda vacía al botón "Subir".
 */
export function focusAfterRemoval(bookIds: readonly string[], removedId: string): FocusTarget {
  const index = bookIds.indexOf(removedId);
  const rest = bookIds.filter((id) => id !== removedId);
  if (rest.length === 0) return { kind: "upload" };
  if (index === -1) return { kind: "book", bookId: rest[0]! };
  const next = rest[Math.min(index, rest.length - 1)]!;
  return { kind: "book", bookId: next };
}

/* Ids del DOM: el foco se mueve a tarjetas y botones que se acaban de (re)renderizar */
export const bookCardId = (bookId: string) => `book-${bookId}`;
export const bookTitleId = (bookId: string) => `book-${bookId}-title`;
export const bookMenuButtonId = (bookId: string) => `book-${bookId}-menu`;
/** El botón "Subir" visible: el del encabezado o el de la biblioteca vacía (nunca los dos) */
export const UPLOAD_BUTTON_ID = "library-upload";
