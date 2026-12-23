import type { Settings } from '@pdfbook/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { fetchSettings, saveLastColor, saveSettings } from '../src/api/settings';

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

  const first = saveSettings({ theme: 'dark', zoom: 'width', lastColor: 'important' });
  const second = saveSettings({ theme: 'sepia', zoom: 'page', lastColor: 'doubt' });
  const settings = fetchSettings();

  await expect(first).rejects.toMatchObject({ status: 500 });
  await second;
  expect(await settings).toEqual({ theme: 'sepia', zoom: 'page', lastColor: 'doubt' });
  expect(log).toEqual(['empieza dark', 'termina dark', 'empieza sepia', 'termina sepia', 'lee']);
});

test('guardar el último color conserva el tema y el zoom que tiene el servidor', async () => {
  let saved: Settings = { theme: 'light', zoom: 'width', lastColor: 'important' };
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'PUT') return Response.json(saved);
    saved = JSON.parse(init.body as string) as Settings;
    return new Response(null, { status: 204 });
  });

  void saveSettings({ theme: 'dark', zoom: 'page', lastColor: 'important' });
  await saveLastColor('review');

  expect(saved).toEqual({ theme: 'dark', zoom: 'page', lastColor: 'review' });
});
