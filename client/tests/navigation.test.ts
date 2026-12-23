import { describe, expect, test } from 'vitest';
import { getDestinationTop, toOutline } from '../src/pdf/destination';
import { parsePageNumber } from '../src/reader/page-number';

describe('parsePageNumber', () => {
  test.each([
    ['1', 1],
    [' 23 ', 23],
    ['232', 232],
    ['007', 7],
  ])('acepta %j', (text, page) => {
    expect(parsePageNumber(text, 232)).toBe(page);
  });

  test.each(['', '0', '233', '-1', '1.5', '1e2', 'xii'])('rechaza %j', (text) => {
    expect(parsePageNumber(text, 232)).toBeNull();
  });
});

describe('toOutline', () => {
  test('un PDF sin índice tiene una lista vacía', () => {
    expect(toOutline(null)).toEqual([]);
  });

  test('conserva los niveles y completa los títulos vacíos', () => {
    const child = { title: ' ', dest: null, items: [] };

    expect(toOutline([{ title: ' Parte I ', dest: 'p1', count: 1, items: [child] }])).toEqual([
      {
        title: 'Parte I',
        destination: 'p1',
        isOpen: true,
        items: [{ title: '(Sin título)', destination: null, isOpen: false, items: [] }],
      },
    ]);
  });
});

test.each([
  [[0, { name: 'XYZ' }, 10, 700, null], 700],
  [[0, { name: 'XYZ' }, null, null, null], null],
  [[0, { name: 'FitH' }, 500], 500],
  [[0, { name: 'FitR' }, 1, 2, 3, 400], 400],
  [[0, { name: 'Fit' }], null],
  [[0], null],
])('la altura del destino %j es %j', (destination, top) => {
  expect(getDestinationTop(destination)).toBe(top);
});
