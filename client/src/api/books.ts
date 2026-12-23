import { bookListSchema, bookSchema, type BookDetails, type UpdateBookInput } from '@pdfbook/shared';
import { api, ApiRequestError } from './client';

export async function fetchBooks(signal?: AbortSignal) {
  const response = await api.request('/books', { signal });
  return bookListSchema.parse(await response.json());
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
}

export async function uploadBook(
  { title, author, pdf, cover, pageCount, hasText }: NewBook,
  options: { signal: AbortSignal; onProgress: (progress: number) => void },
) {
  const body = new FormData();
  body.set('title', title);
  if (author) body.set('author', author);
  body.set('pageCount', String(pageCount));
  body.set('hasText', String(hasText));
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
