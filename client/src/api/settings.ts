import { settingsSchema, type HighlightColor, type Settings } from '@pdfbook/shared';
import { api } from './client';

// Los guardados van de a uno: si llegaran desordenados, quedaría un ajuste viejo.
let pendingSave: Promise<unknown> = Promise.resolve();

async function requestSettings(signal?: AbortSignal) {
  const response = await api.request('/settings', { signal });
  return settingsSchema.parse(await response.json());
}

function putSettings(settings: Settings) {
  return api.request('/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
    keepalive: true,
  });
}

function enqueue(send: () => Promise<unknown>) {
  const save = pendingSave.then(send);
  pendingSave = save.catch(() => {});
  return save;
}

export async function fetchSettings(signal?: AbortSignal) {
  await pendingSave;
  return requestSettings(signal);
}

export const saveSettings = (settings: Settings) => enqueue(() => putSettings(settings));

/**
 * Parte de lo que tiene el servidor: subrayar no puede cambiar el tema ni el zoom, que acá pueden ser
 * los de otro momento o los que se usan cuando falla la carga.
 */
export const saveLastColor = (lastColor: HighlightColor) =>
  enqueue(async () => putSettings({ ...(await requestSettings()), lastColor }));
