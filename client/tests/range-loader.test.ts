import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../src/api/client';
import { createRangeLoader } from '../src/pdf/range-loader';

const CHUNK = new ArrayBuffer(4);
const offline = () => new ApiRequestError(0, 'Sin conexión');

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function createLoader() {
  const loadRange = vi.fn<(begin: number, end: number, signal: AbortSignal) => Promise<ArrayBuffer>>(
    async () => CHUNK,
  );
  const onRange = vi.fn();
  const onError = vi.fn();
  return { loader: createRangeLoader({ loadRange, onRange, onError }), loadRange, onRange, onError };
}

test('entrega la parte pedida', async () => {
  const { loader, onRange, onError } = createLoader();

  await loader.request(10, 14);

  expect(onRange).toHaveBeenCalledExactlyOnceWith(10, CHUNK);
  expect(onError).not.toHaveBeenCalled();
});

test('reintenta solo ante una falla pasajera', async () => {
  const { loader, loadRange, onRange, onError } = createLoader();
  loadRange.mockRejectedValueOnce(offline()).mockRejectedValueOnce(new ApiRequestError(500, ''));

  void loader.request(0, 4);
  await vi.runAllTimersAsync();

  expect(loadRange).toHaveBeenCalledTimes(3);
  expect(onRange).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
});

test('si sigue fallando avisa, y `retry` pide de nuevo solo lo que faltó', async () => {
  const { loader, loadRange, onRange, onError } = createLoader();
  await loader.request(0, 4);
  loadRange.mockImplementation(() => Promise.reject(offline()));

  void loader.request(4, 8);
  await vi.runAllTimersAsync();
  expect(onError).toHaveBeenCalledOnce();

  loadRange.mockReset().mockResolvedValue(CHUNK);
  loader.retry();
  await vi.runAllTimersAsync();

  expect(loadRange).toHaveBeenCalledExactlyOnceWith(4, 8, expect.any(AbortSignal));
  expect(onRange).toHaveBeenLastCalledWith(4, CHUNK);
});

test('no insiste si el libro ya no existe', async () => {
  const { loader, loadRange, onError } = createLoader();
  loadRange.mockRejectedValue(new ApiRequestError(404, 'No encontramos ese libro'));

  await loader.request(0, 4);

  expect(loadRange).toHaveBeenCalledOnce();
  expect(onError).toHaveBeenCalledOnce();
});

test('después de cerrar el libro no entrega, no reintenta ni avisa', async () => {
  const { loader, loadRange, onRange, onError } = createLoader();
  void loader.request(0, 4);
  loadRange.mockRejectedValueOnce(offline());
  void loader.request(4, 8);

  loader.abort();
  await vi.runAllTimersAsync();

  expect(loadRange).toHaveBeenCalledTimes(2);
  expect(onRange).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});
