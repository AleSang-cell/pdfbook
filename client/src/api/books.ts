import {
  bookListSchema,
  bookSchema,
  type BookDetails,
  type ReadingProgress,
  type UpdateBookInput,
} from '@pdfbook/shared';
import { api, ApiRequestError, CONNECTION_ERROR } from './client';

// Al salir del lector se guarda la posición y, a la vez, se pide la biblioteca. Los libros se leen
// después de que terminen esos guardados, para no mostrar el progreso anterior.
let pendingProgress: Promise<unknown> = Promise.resolve();

export function saveProgress(id: string, progress: ReadingProgress) {
  const request = api.request(`/books/${id}/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(progress),
    // Termina de enviarse aunque se cierre la pestaña.
    keepalive: true,
  });
  pendingProgress = Promise.allSettled([pendingProgress, request]);
  return request;
}

export async function fetchBooks(signal?: AbortSignal) {
  await pendingProgress;
  const response = await api.request('/books', { signal });
  return bookListSchema.parse(await response.json());
}

export async function fetchBook(id: string, signal?: AbortSignal) {
  await pendingProgress;
  const response = await api.request(`/books/${id}`, { signal });
  return bookSchema.parse(await response.json());
}

/** Una parte del PDF: desde el byte `begin` hasta `end`, sin incluirlo. */
export async function fetchBookRange(id: string, begin: number, end: number, signal?: AbortSignal) {
  const response = await api.request(`/books/${id}/file`, {
    headers: { Range: `bytes=${begin}-${end - 1}` },
    signal,
  });
  const chunk = await response.arrayBuffer().catch(() => null);
  // La conexión se cortó a mitad de camino, o no llegó la parte pedida.
  if (response.status !== 206 || chunk?.byteLength !== end - begin) {
    throw new ApiRequestError(0, CONNECTION_ERROR);
  }
  return chunk;
}

export async function fetchCover(id: string, signal?: AbortSignal) {
  const response = await api.request(`/books/${id}/cover`, { signal });
  return response.blob();
}

interface NewBook extends BookDetails {
  pdf: Blob;
  cover: Blob;
  pageCount: number;
  hasText: boolean;
  tagIds: string[];
}

export async function uploadBook(
  { title, author, pdf, cover, pageCount, hasText, tagIds }: NewBook,
  options: { signal: AbortSignal; onProgress: (progress: number) => void },
) {
  const body = new FormData();
  body.set('title', title);
  if (author) body.set('author', author);
  body.set('pageCount', String(pageCount));
  body.set('hasText', String(hasText));
  body.set('tagIds', JSON.stringify(tagIds));
  // Sin el nombre original, y con el tipo correcto aunque el sistema no lo haya reconocido.
  body.set('pdf', new Blob([pdf], { type: 'application/pdf' }), 'book.pdf');
  body.set('cover', cover, 'cover.jpg');

  const response = await api.upload('/books', body, options);
  return bookSchema.parse(await response.json());
}

export async function updateBook(id: string, input: UpdateBookInput) {
  const response = await api.request(`/books/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return bookSchema.parse(await response.json());
}

export async function deleteBook(id: string) {
  try {
    await api.request(`/books/${id}`, { method: 'DELETE' });
  } catch (error) {
    // Ya no existe, por ejemplo porque se borró desde otra pestaña: es lo que se buscaba.
    if (!(error instanceof ApiRequestError && error.status === 404)) throw error;
  }
}
