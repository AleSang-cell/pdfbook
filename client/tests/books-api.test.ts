import { afterEach, expect, test, vi } from 'vitest';
import { deleteBook } from '../src/api/books';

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
