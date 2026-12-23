import { bookListSchema, bookSchema, type UpdateBookInput } from '@pdfbook/shared';
import { api, ApiRequestError } from './client';

export async function fetchBooks(signal?: AbortSignal) {
  const response = await api.request('/books', { signal });
  return bookListSchema.parse(await response.json());
}

export async function fetchCover(id: string, signal?: AbortSignal) {
  const response = await api.request(`/books/${id}/cover`, { signal });
  return response.blob();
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
