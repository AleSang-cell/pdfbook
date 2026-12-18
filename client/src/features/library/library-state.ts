import type { Book } from "@pdfbook/shared";

/*
 * Estado de la grilla de la biblioteca, como un reducer puro. Los libros se guardan en el
 * orden del server; agregar, actualizar y quitar lo mantienen sin recargar la lista.
 */

export type LibraryState = {
  status: "loading" | "ready" | "error";
  /** La etiqueta del filtro que se cargó (o se está cargando); null = todos */
  tagId: string | null;
  books: Book[];
  /** Mensaje para mostrar si status es "error" */
  error: string | null;
  /**
   * Si el usuario tiene algún libro, más allá del filtro; null si todavía no se sabe.
   * Decide si se muestra la biblioteca vacía o el botón "Subir" del encabezado.
   */
  hasBooks: boolean | null;
};

export type LibraryAction =
  | { type: "load"; tagId: string | null }
  | { type: "loaded"; tagId: string | null; books: Book[] }
  | { type: "failed"; tagId: string | null; error: string }
  | { type: "added"; book: Book }
  | { type: "updated"; book: Book }
  | { type: "removed"; bookId: string };

export const initialLibraryState: LibraryState = {
  status: "loading",
  tagId: null,
  books: [],
  error: null,
  hasBooks: null,
};

/** Fechas ISO 8601 en UTC (como las manda el server): se comparan como texto */
function compareDesc(a: string, b: string) {
  return a < b ? 1 : a > b ? -1 : 0;
}

/**
 * El mismo orden que GET /books: last_read_at desc (los nunca leídos al final), después
 * created_at desc y, si empatan, id desc (los ids son UUIDv7, ordenados por fecha).
 */
export function compareBooks(a: Book, b: Book): number {
  if (a.lastReadAt !== b.lastReadAt) {
    if (a.lastReadAt === null) return 1;
    if (b.lastReadAt === null) return -1;
    const byRead = compareDesc(a.lastReadAt, b.lastReadAt);
    if (byRead !== 0) return byRead;
  }
  return compareDesc(a.createdAt, b.createdAt) || compareDesc(a.id, b.id);
}

/** Inserta (o reemplaza, si ya estaba) un libro en su lugar dentro de una lista ordenada */
export function insertBook(books: readonly Book[], book: Book): Book[] {
  const rest = books.filter((b) => b.id !== book.id);
  const index = rest.findIndex((b) => compareBooks(book, b) < 0);
  if (index === -1) return [...rest, book];
  return [...rest.slice(0, index), book, ...rest.slice(index)];
}

/** Si un libro entra en el filtro (null = todos) */
export const matchesFilter = (book: Book, tagId: string | null) =>
  tagId === null || book.tags.some((tag) => tag.id === tagId);

export function libraryReducer(state: LibraryState, action: LibraryAction): LibraryState {
  switch (action.type) {
    case "load":
      if (state.status === "loading" && state.tagId === action.tagId) return state;
      return { ...state, status: "loading", tagId: action.tagId, books: [], error: null };

    case "loaded":
      // Respuesta de un filtro que ya no es el actual
      if (state.status !== "loading" || state.tagId !== action.tagId) return state;
      return {
        ...state,
        status: "ready",
        books: action.books,
        hasBooks: action.books.length > 0 ? true : action.tagId === null ? false : state.hasBooks,
      };

    case "failed":
      if (state.status !== "loading" || state.tagId !== action.tagId) return state;
      return { ...state, status: "error", error: action.error };

    case "added": {
      if (state.status !== "ready") return { ...state, hasBooks: true };
      const books = matchesFilter(action.book, state.tagId)
        ? insertBook(state.books, action.book)
        : state.books;
      return { ...state, books, hasBooks: true };
    }

    case "updated": {
      if (state.status !== "ready" || !state.books.some((b) => b.id === action.book.id)) {
        return state;
      }
      // Si le sacaron la etiqueta del filtro, se va de la grilla
      if (!matchesFilter(action.book, state.tagId)) {
        return { ...state, books: state.books.filter((b) => b.id !== action.book.id) };
      }
      // Editar no cambia las fechas del orden: se reemplaza en el mismo lugar
      return {
        ...state,
        books: state.books.map((b) => (b.id === action.book.id ? action.book : b)),
      };
    }

    case "removed": {
      if (state.status !== "ready") return state;
      const books = state.books.filter((b) => b.id !== action.bookId);
      if (books.length === state.books.length) return state;
      return {
        ...state,
        books,
        // Sin filtro, la lista es toda la biblioteca
        hasBooks: state.tagId === null ? books.length > 0 : state.hasBooks,
      };
    }
  }
}
