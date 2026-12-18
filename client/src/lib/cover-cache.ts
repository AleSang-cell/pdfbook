import { fetchCover } from "./books-api";

/*
 * Portadas de los libros como object URLs, en un caché a nivel de módulo (bookId → URL).
 * Las portadas se piden con fetch (necesitan el Bearer), así que <img> recibe una blob: URL.
 *
 * - Dos tarjetas o dos renders que piden la misma portada comparten el pedido en curso.
 * - evictCover(bookId) revoca la URL (al borrar un libro).
 * - clearCovers() revoca todo (al cerrar sesión o vencer la sesión): otro usuario en la misma
 *   pestaña no puede ver portadas ajenas.
 */

type Entry = {
  url?: string;
  pending?: Promise<string>;
  controller?: AbortController;
};

const entries = new Map<string, Entry>();

const discardedError = () => new DOMException("La portada se descartó", "AbortError");

/** La URL si ya está cargada (sin pedir nada) */
export function peekCover(bookId: string): string | undefined {
  return entries.get(bookId)?.url;
}

/**
 * La URL de la portada; la pide si no está. Si falla, rechaza y no queda nada guardado
 * (el próximo pedido vuelve a intentar). Si se descarta con evict o clear mientras se pide,
 * rechaza con AbortError.
 */
export function loadCover(bookId: string): Promise<string> {
  const existing = entries.get(bookId);
  if (existing?.url) return Promise.resolve(existing.url);
  if (existing?.pending) return existing.pending;

  const controller = new AbortController();
  const entry: Entry = { controller };
  entry.pending = fetchCover(bookId, { signal: controller.signal }).then(
    (blob) => {
      // Se descartó mientras se pedía: no se crea una URL que nadie va a revocar
      if (entries.get(bookId) !== entry) throw discardedError();
      const url = URL.createObjectURL(blob);
      entry.url = url;
      entry.pending = undefined;
      entry.controller = undefined;
      return url;
    },
    (error: unknown) => {
      if (entries.get(bookId) === entry) entries.delete(bookId);
      throw error;
    },
  );
  entries.set(bookId, entry);
  return entry.pending;
}

/** Descarta la portada de un libro: revoca la URL o cancela el pedido en curso */
export function evictCover(bookId: string): void {
  const entry = entries.get(bookId);
  if (!entry) return;
  entries.delete(bookId);
  entry.controller?.abort();
  if (entry.url) URL.revokeObjectURL(entry.url);
}

/** Descarta todas las portadas */
export function clearCovers(): void {
  for (const bookId of [...entries.keys()]) evictCover(bookId);
}

/** Letra para el placeholder: la primera letra o número del título, en mayúscula */
export function coverInitial(title: string): string {
  const match = /[\p{L}\p{N}]/u.exec(title);
  return match ? match[0].toLocaleUpperCase("es") : "?";
}
