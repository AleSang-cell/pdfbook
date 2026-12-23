import { settingsSchema, type Settings } from '@pdfbook/shared';
import { api } from './client';

// Los guardados van de a uno: si llegaran desordenados, quedaría un ajuste viejo.
let pendingSave: Promise<unknown> = Promise.resolve();

export async function fetchSettings(signal?: AbortSignal) {
  await pendingSave;
  const response = await api.request('/settings', { signal });
  return settingsSchema.parse(await response.json());
}

export function saveSettings(settings: Settings) {
  const save = pendingSave.then(() =>
    api.request('/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
      keepalive: true,
    }),
  );
  pendingSave = save.catch(() => {});
  return save;
}
