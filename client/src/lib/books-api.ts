import { COVER_MIME_TYPE, type Book, type BookUpdate, type BookUploadMeta } from "@pdfbook/shared";
import { apiFetch, apiFetchBlob, apiUpload, type ApiUploadOptions } from "./api";

type RequestOptions = { signal?: AbortSignal };

/** GET /books, en el orden del server. Con tagId, solo los libros con esa etiqueta */
export function listBooks(
  options: RequestOptions & { tagId?: string | null } = {},
): Promise<Book[]> {
  const query = options.tagId ? `?tag=${encodeURIComponent(options.tagId)}` : "";
  return apiFetch<Book[]>(`/books${query}`, { signal: options.signal });
}

/**
 * POST /books. El orden de las partes importa: `meta` primero, así el server lo tiene
 * cuando llegan los archivos.
 */
export function uploadBook(
  meta: BookUploadMeta,
  file: File,
  cover: Blob,
  options: ApiUploadOptions = {},
): Promise<Book> {
  const form = new FormData();
  form.append("meta", JSON.stringify(meta));
  form.append("file", file);
  form.append("cover", new File([cover], "cover.webp", { type: COVER_MIME_TYPE }));
  return apiUpload<Book>("/books", form, options);
}

/** PATCH /books/:id. tagIds reemplaza el conjunto completo de etiquetas */
export function updateBook(bookId: string, input: BookUpdate): Promise<Book> {
  return apiFetch<Book>(`/books/${encodeURIComponent(bookId)}`, { method: "PATCH", json: input });
}

/** DELETE /books/:id: borra el libro, sus archivos y sus anotaciones */
export function deleteBook(bookId: string): Promise<void> {
  return apiFetch<void>(`/books/${encodeURIComponent(bookId)}`, { method: "DELETE" });
}

/** GET /books/:id/cover. Necesita el Bearer: por eso no sirve un <img src> directo */
export function fetchCover(bookId: string, options: RequestOptions = {}): Promise<Blob> {
  return apiFetchBlob(`/books/${encodeURIComponent(bookId)}/cover`, { signal: options.signal });
}
