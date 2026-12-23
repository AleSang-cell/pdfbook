import { expect, test } from 'vitest';
import { getProgressPercent } from '../src/library/progress-percent';

const at = (lastPage: number, pageCount: number) =>
  getProgressPercent({
    pageCount,
    progress: { lastPage, lastPosition: 0, lastReadAt: '2026-12-23T12:00:00.000Z' },
  });

test('no hay progreso si el libro no se abrió', () => {
  expect(getProgressPercent({ pageCount: 10, progress: null })).toBeNull();
});

test('es la parte leída, y llega a 100 solo en la última página', () => {
  expect(at(1, 1000)).toBe(1);
  expect(at(23, 232)).toBe(9);
  expect(at(999, 1000)).toBe(99);
  expect(at(1000, 1000)).toBe(100);
});
