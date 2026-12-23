import { expect, test } from 'vitest';
import {
  countMatches,
  getMatchNumber,
  searchBook,
  stepMatch,
  type SearchResults,
} from '../src/reader/search-results';

// En el orden en que se encontraron, empezando por la página 5.
const RESULTS: SearchResults = new Map([
  [5, [10, 20]],
  [9, [3]],
  [2, [1, 2, 3]],
]);

test('cuenta y numera en el orden del libro', () => {
  expect(countMatches(RESULTS)).toBe(6);
  expect(getMatchNumber(RESULTS, { page: 2, index: 0 })).toBe(1);
  expect(getMatchNumber(RESULTS, { page: 5, index: 1 })).toBe(5);
});

test('avanza y retrocede, y da la vuelta', () => {
  const visit = (step: 1 | -1) => {
    let match = { page: 5, index: 1 };
    return Array.from({ length: 6 }, () => {
      match = stepMatch(RESULTS, match, step);
      return getMatchNumber(RESULTS, match);
    });
  };

  expect(visit(1)).toEqual([6, 1, 2, 3, 4, 5]);
  expect(visit(-1)).toEqual([4, 3, 2, 1, 6, 5]);
});

test('con un solo resultado se queda en él', () => {
  const results = new Map([[3, [7]]]);

  expect(stepMatch(results, { page: 3, index: 0 }, 1)).toEqual({ page: 3, index: 0 });
  expect(stepMatch(results, { page: 3, index: 0 }, -1)).toEqual({ page: 3, index: 0 });
});

test('busca desde la página actual y da la vuelta', async () => {
  const visited: number[] = [];
  const progress: [number[], boolean][] = [];

  await searchBook({
    pageCount: 5,
    startPage: 4,
    findInPage: async (page) => {
      visited.push(page);
      return page === 5 || page === 2 ? [0] : [];
    },
    signal: new AbortController().signal,
    onProgress: (results, isDone) => progress.push([[...results.keys()], isDone]),
  });

  expect(visited).toEqual([4, 5, 1, 2, 3]);
  // El primer resultado se avisa enseguida.
  expect(progress[0]).toEqual([[5], false]);
  expect(progress.at(-1)).toEqual([[5, 2], true]);
});

test('se corta al cancelarla', async () => {
  const controller = new AbortController();
  const visited: number[] = [];

  await searchBook({
    pageCount: 5,
    startPage: 1,
    findInPage: async (page) => {
      visited.push(page);
      if (page === 2) controller.abort();
      return [0];
    },
    signal: controller.signal,
    onProgress: (results) => expect(results.has(2)).toBe(false),
  });

  expect(visited).toEqual([1, 2]);
});
