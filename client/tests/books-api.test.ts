import { afterEach, expect, test, vi } from 'vitest';
import { deleteBook, fetchBookRange } from '../src/api/books';

function respondWith(status: number) {
  const body = status === 204 ? null : JSON.stringify({ message: 'Error' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([204, 404])('da por borrado un libro si el servidor responde %i', async (status) => {
  respondWith(status);

  await expect(deleteBook('id')).resolves.toBeUndefined();
});

test('avisa si no se pudo borrar', async () => {
  respondWith(500);

  await expect(deleteBook('id')).rejects.toMatchObject({ status: 500 });
});

test('pide un rango del PDF, sin incluir el último byte', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('abcd', { status: 206 }));
  vi.stubGlobal('fetch', fetch);

  const chunk = await fetchBookRange('id', 10, 14);

  expect(new TextDecoder().decode(chunk)).toBe('abcd');
  expect(fetch.mock.calls[0]![0]).toBe('/api/books/id/file');
  expect(new Headers(fetch.mock.calls[0]![1]?.headers).get('Range')).toBe('bytes=10-13');
});

test.each([
  ['incompleto', 'ab', 206],
  ['que no es el pedido', 'abcd', 200],
])('trata como falla de conexión un rango %s', async (_name, body, status) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));

  await expect(fetchBookRange('id', 10, 14)).rejects.toMatchObject({ status: 0 });
});
