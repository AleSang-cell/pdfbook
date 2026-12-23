import {
  annotationListSchema,
  annotationSchema,
  type CreateAnnotationInput,
  type UpdateHighlightInput,
} from '@pdfbook/shared';
import { api, ApiRequestError } from './client';

/** El navegador rechaza una petición con `keepalive` si pesa más de 64 KB. */
const KEEPALIVE_MAX_LENGTH = 20_000;

export async function fetchAnnotations(bookId: string) {
  const response = await api.request(`/books/${bookId}/annotations`);
  return annotationListSchema.parse(await response.json());
}

/** Si ya estaba guardada, o la página ya tenía un marcador, devuelve la que hay. */
export async function createAnnotation(bookId: string, input: CreateAnnotationInput) {
  const body = JSON.stringify(input);
  const response = await api.request(`/books/${bookId}/annotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: body.length <= KEEPALIVE_MAX_LENGTH,
  });
  return annotationSchema.parse(await response.json());
}

/** El color y la nota de un subrayado, o el texto de una nota suelta. */
export async function updateAnnotation(id: string, changes: UpdateHighlightInput) {
  const body = JSON.stringify(changes);
  const response = await api.request(`/annotations/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: body.length <= KEEPALIVE_MAX_LENGTH,
  });
  return annotationSchema.parse(await response.json());
}

export async function deleteAnnotation(id: string) {
  try {
    await api.request(`/annotations/${id}`, { method: 'DELETE', keepalive: true });
  } catch (error) {
    // Ya no existe: es lo que se buscaba.
    if (!(error instanceof ApiRequestError && error.status === 404)) throw error;
  }
}
