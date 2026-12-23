import { describe, expect, test } from 'vitest';
import { pickSamplePages, suggestAuthor, suggestTitle } from '../src/pdf/suggestions';

describe('suggestTitle', () => {
  test('usa el título de los metadatos', () => {
    expect(suggestTitle('  Rayuela\u0000 ', 'archivo.pdf')).toBe('Rayuela');
  });

  test.each([undefined, null, 42, '', '  ', '\u0000'])(
    'usa el nombre del archivo si los metadatos traen %j',
    (title) => {
      expect(suggestTitle(title, 'Mi libro v1.2.PDF')).toBe('Mi libro v1.2');
    },
  );

  test('recorta un título más largo que el máximo', () => {
    expect(suggestTitle('a'.repeat(1000), 'archivo.pdf')).toHaveLength(300);
  });
});

test('suggestAuthor deja el autor vacío si no está en los metadatos', () => {
  expect(suggestAuthor(' Julio Cortázar ')).toBe('Julio Cortázar');
  expect(suggestAuthor(undefined)).toBe('');
});

describe('pickSamplePages', () => {
  test('usa todas las páginas de un libro corto', () => {
    expect(pickSamplePages(1)).toEqual([1]);
    expect(pickSamplePages(3)).toEqual([1, 2, 3]);
    expect(pickSamplePages(10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  test.each([11, 12, 300, 5000])('reparte 10 páginas distintas en un libro de %i', (pageCount) => {
    const pages = pickSamplePages(pageCount);

    expect(new Set(pages).size).toBe(10);
    expect(pages[0]).toBe(1);
    expect(pages.at(-1)).toBe(pageCount);
    expect(pages).toEqual([...pages].sort((a, b) => a - b));
    const gaps = pages.slice(1).map((page, index) => page - pages[index]!);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
  });
});
