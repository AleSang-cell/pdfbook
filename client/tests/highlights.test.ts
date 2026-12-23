import { expect, test } from 'vitest';
import {
  findHighlightAt,
  findSameHighlight,
  groupHighlightsByPage,
  type Highlight,
} from '../src/annotations/highlights';
import { getMenuPosition } from '../src/annotations/menu-position';
import { createPageLayout, getRectBox } from '../src/reader/page-layout';

const highlight = (id: string, ...rects: Highlight['rects']) => ({ id, rects }) as Highlight;

test('encuentra el subrayado de un punto, y el de arriba si se superponen', () => {
  const first = highlight(
    'a',
    { x: 10, y: 10, width: 80, height: 2 },
    { x: 10, y: 13, width: 30, height: 2 },
  );
  const second = highlight('b', { x: 40, y: 10, width: 20, height: 2 });
  const find = (x: number, y: number) => findHighlightAt([first, second], x, y)?.id;

  expect(find(15, 11)).toBe('a');
  expect(find(20, 14)).toBe('a');
  expect(find(60, 14)).toBeUndefined();
  expect(find(50, 11)).toBe('b');
});

test('en cada página, los más cortos van arriba y a igual largo el más nuevo', () => {
  const create = (id: string, page: number, text: string) =>
    ({ id, page, text, type: 'highlight' }) as Highlight;
  const pages = groupHighlightsByPage([
    create('corto', 1, 'pampa'),
    create('largo', 1, 'la inmensa pampa'),
    create('otra página', 2, 'el desierto'),
    create('corto nuevo', 1, 'llano'),
  ]);

  expect(pages.get(1)?.map(({ id }) => id)).toEqual(['largo', 'corto', 'corto nuevo']);
  expect(pages.get(2)).toHaveLength(1);
});

test('reconoce la misma selección aunque la posición varíe un poco', () => {
  const rect = { x: 10, y: 10, width: 8, height: 2 };
  const current = { ...highlight('a', rect), text: 'pampa' };
  const find = (text: string, change = {}) =>
    findSameHighlight([current], { text, rects: [{ ...rect, ...change }] })?.id;

  expect(find('pampa')).toBe('a');
  expect(find('pampa', { x: 10.02, width: 8.9 })).toBe('a');
  // La misma palabra en otro lugar, y otro texto en el mismo.
  expect(find('pampa', { x: 30 })).toBeUndefined();
  expect(find('pampa', { y: 13 })).toBeUndefined();
  expect(find('pampas')).toBeUndefined();
});

test('pasa una posición en porcentajes al lugar que ocupa en el scroll', () => {
  const layout = createPageLayout({
    pageCount: 2,
    zoom: 'width',
    viewportWidth: 1100,
    viewportHeight: 800,
    topInset: 52,
    knownSizes: new Map(),
    estimatedSize: { width: 450, height: 600 },
  });
  const view = { layout, scrollTop: 0, width: 1100, height: 800 };

  // Páginas de 900 × 1200, centradas. La segunda empieza en 70 + 1200 + 18.
  expect(getRectBox(view, 2, { x: 10, y: 50, width: 20, height: 1 })).toEqual({
    left: 190,
    top: 1888,
    right: 370,
    bottom: 1900,
  });
});

const view = { left: 0, top: 1052, right: 1000, bottom: 1900 };
const size = { width: 400, height: 60 };
const line = (top: number, left = 300, right = 700) => ({ left, top, right, bottom: top + 20 });

test('el menú va arriba del primer renglón, centrado', () => {
  expect(getMenuPosition({ first: line(1300), last: line(1400), view, ...size })).toEqual({
    left: 300,
    top: 1230,
  });
});

test('si la barra lo taparía, el menú va abajo del último renglón', () => {
  expect(getMenuPosition({ first: line(1100), last: line(1200), view, ...size })?.top).toBe(1230);
});

test('el menú no se sale de la pantalla', () => {
  const leftLine = line(1300, 0, 40);
  const rightLine = line(1300, 960, 1000);
  expect(getMenuPosition({ first: leftLine, last: leftLine, view, ...size })?.left).toBe(8);
  expect(getMenuPosition({ first: rightLine, last: rightLine, view, ...size })?.left).toBe(592);
  // La selección ocupa toda la pantalla.
  expect(getMenuPosition({ first: line(900), last: line(2000), view, ...size })?.top).toBe(1832);
});

test('no hay menú si el texto no está a la vista', () => {
  expect(getMenuPosition({ first: line(900), last: line(950), view, ...size })).toBeNull();
  expect(getMenuPosition({ first: line(1950), last: line(1980), view, ...size })).toBeNull();
});
