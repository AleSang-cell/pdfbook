import { expect, test } from 'vitest';
import { getCanvasPixelRatio } from '../src/pdf/page-size';

test('usa la resolución de la pantalla en una página común', () => {
  expect(getCanvasPixelRatio({ width: 900, height: 1273 }, 2)).toBe(2);
});

test('baja la resolución si el canvas sería demasiado grande', () => {
  const size = { width: 900, height: 30_000 };

  const ratio = getCanvasPixelRatio(size, 2);

  expect(size.height * ratio).toBeLessThanOrEqual(16_384);
  expect(size.width * size.height * ratio ** 2).toBeLessThanOrEqual(2 ** 25 + 1);
});
