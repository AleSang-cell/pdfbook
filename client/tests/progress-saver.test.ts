import type { ReadingProgress } from '@pdfbook/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../src/api/client';
import { createProgressSaver } from '../src/reader/progress-saver';

const at = (lastPage: number): ReadingProgress => ({ lastPage, lastPosition: 0 });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function createSaver() {
  const save = vi.fn<(progress: ReadingProgress) => Promise<void>>(async () => {});
  const saver = createProgressSaver(save);
  saver.open();
  return { saver, save };
}

test('guarda una sola vez, al dejar de moverse', async () => {
  const { saver, save } = createSaver();

  for (const page of [1, 2, 3]) {
    saver.update(at(page));
    await vi.advanceTimersByTimeAsync(500);
  }
  expect(save).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(500);
  expect(save).toHaveBeenCalledExactlyOnceWith(at(3));
});

test('no vuelve a guardar la misma posición', async () => {
  const { saver, save } = createSaver();
  saver.update(at(1));
  await vi.runAllTimersAsync();

  saver.update(at(1));
  saver.flush();
  await vi.runAllTimersAsync();

  expect(save).toHaveBeenCalledOnce();
});

test('al cerrar guarda sin esperar', () => {
  const { saver, save } = createSaver();
  saver.update(at(5));

  saver.close();

  expect(save).toHaveBeenCalledExactlyOnceWith(at(5));
});

test('si falla la conexión, reintenta con la última posición', async () => {
  const { saver, save } = createSaver();
  save.mockRejectedValueOnce(new ApiRequestError(0, 'Sin conexión'));

  saver.update(at(5));
  await vi.runAllTimersAsync();

  expect(save.mock.calls).toEqual([[at(5)], [at(5)]]);
});

test('no reintenta si el servidor la rechaza, ni con el libro cerrado', async () => {
  const { saver, save } = createSaver();
  save.mockRejectedValueOnce(new ApiRequestError(404, 'No encontramos ese libro'));
  saver.update(at(5));
  await vi.runAllTimersAsync();
  expect(save).toHaveBeenCalledOnce();

  save.mockRejectedValueOnce(new ApiRequestError(0, 'Sin conexión'));
  saver.update(at(6));
  saver.close();
  await vi.runAllTimersAsync();
  expect(save).toHaveBeenCalledTimes(2);
});
