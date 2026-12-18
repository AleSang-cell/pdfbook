import { COVER_MIME_TYPE, type Book, type BookUploadMeta } from "@pdfbook/shared";
import { apiFetch, apiUpload, type ApiUploadOptions } from "./api";

export function listBooks(options: { signal?: AbortSignal } = {}): Promise<Book[]> {
  return apiFetch<Book[]>("/books", { signal: options.signal });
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
