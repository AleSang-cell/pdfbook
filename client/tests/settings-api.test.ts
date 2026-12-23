import type { Settings } from '@pdfbook/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { fetchSettings, saveSettings } from '../src/api/settings';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('guarda de a uno y en orden, aunque uno falle, y lee después', async () => {
  const log: string[] = [];
  let saved: Settings | null = null;
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'PUT') {
      log.push('lee');
      return Response.json(saved);
    }
    const settings = JSON.parse(init.body as string) as Settings;
    log.push(`empieza ${settings.theme}`);
    // El primero es el más lento.
    await new Promise((resolve) => setTimeout(resolve, settings.theme === 'dark' ? 20 : 0));
    log.push(`termina ${settings.theme}`);
    if (settings.theme === 'dark') return Response.json({ message: 'Error' }, { status: 500 });
    saved = settings;
    return new Response(null, { status: 204 });
  });

  const first = saveSettings({ theme: 'dark', zoom: 'width' });
  const second = saveSettings({ theme: 'sepia', zoom: 'page' });
  const settings = fetchSettings();

  await expect(first).rejects.toMatchObject({ status: 500 });
  await second;
  expect(await settings).toEqual({ theme: 'sepia', zoom: 'page' });
  expect(log).toEqual(['empieza dark', 'termina dark', 'empieza sepia', 'termina sepia', 'lee']);
});
