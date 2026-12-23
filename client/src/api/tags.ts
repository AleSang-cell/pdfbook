import { tagListSchema, tagSchema } from '@pdfbook/shared';
import { api } from './client';

export async function fetchTags(signal?: AbortSignal) {
  const response = await api.request('/tags', { signal });
  return tagListSchema.parse(await response.json());
}

/** Si ya existe, devuelve la que hay. */
async function createTag(name: string) {
  const response = await api.request('/tags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return tagSchema.parse(await response.json());
}

/** Crea las que falten y devuelve los `id`. Sirve también si alguna se borró desde otra pestaña. */
export async function saveTags(names: string[]) {
  const tags = await Promise.all(names.map(createTag));
  return tags.map(({ id }) => id);
}
