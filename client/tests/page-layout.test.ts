import { describe, expect, test } from 'vitest';
import type { PageSize } from '../src/pdf/page-size';
import {
  createPageLayout,
  findCurrentPage,
  findPagesBetween,
  findTargetAt,
  getPageWidth,
  getReadingProgress,
  getScrollTop,
  moveScroll,
} from '../src/reader/page-layout';

const PORTRAIT = { width: 100, height: 200 };
const LANDSCAPE = { width: 200, height: 100 };

// Con 100 px de ancho, una página vertical mide 200 y una apaisada 50. Entre páginas hay 18.
function layoutOf(pageCount: number, knownSizes: [number, PageSize][] = [], pageWidth = 100) {
  return createPageLayout({
    pageCount,
    zoom: 'width',
    // Descontados los márgenes, las páginas miden `pageWidth`.
    viewportWidth: pageWidth + 48,
    viewportHeight: 150,
    topInset: 0,
    knownSizes: new Map(knownSizes),
    estimatedSize: PORTRAIT,
  });
}

test('la página ocupa el ancho disponible, con un tope', () => {
  const widthIn = (viewportWidth: number) =>
    getPageWidth(PORTRAIT, { zoom: 'width', viewportWidth, viewportHeight: 900, topInset: 52 });

  expect(widthIn(700)).toBe(652);
  expect(widthIn(2560)).toBe(900);
  expect(widthIn(10)).toBe(1);
});

test('ajustada a la página, entra entera debajo de la barra', () => {
  const options = { zoom: 'page', viewportWidth: 1048, viewportHeight: 888, topInset: 52 } as const;

  // Quedan 800 px de alto y 1000 de ancho.
  expect(getPageWidth(PORTRAIT, options)).toBe(400);
  expect(getPageWidth(LANDSCAPE, options)).toBe(1000);
});

test('ubica las páginas con su tamaño real, o el estimado si no se conoce', () => {
  expect(layoutOf(3, [[2, LANDSCAPE]])).toEqual({
    zoom: 'width',
    widths: [100, 100, 100],
    tops: [18, 236, 304],
    heights: [200, 50, 200],
    totalHeight: 522,
  });
});

test('deja lugar arriba para la barra', () => {
  const { tops, totalHeight } = createPageLayout({
    pageCount: 2,
    zoom: 'width',
    viewportWidth: 148,
    viewportHeight: 150,
    topInset: 52,
    knownSizes: new Map(),
    estimatedSize: PORTRAIT,
  });

  expect(tops).toEqual([70, 288]);
  expect(totalHeight).toBe(506);
});

describe('findPagesBetween', () => {
  test('devuelve solo las páginas de esa zona', () => {
    const layout = layoutOf(1000);

    expect(findPagesBetween(layout, 236, 453)).toEqual([2]);
    expect(findPagesBetween(layout, 300, 500)).toEqual([2, 3]);
  });

  test('no se pasa del principio ni del final', () => {
    const layout = layoutOf(3);

    expect(findPagesBetween(layout, -500, 100)).toEqual([1]);
    expect(findPagesBetween(layout, 500, 9999)).toEqual([3]);
    expect(findPagesBetween(layout, -500, 9999)).toEqual([1, 2, 3]);
  });
});

describe('findCurrentPage', () => {
  test('es la que ocupa más espacio', () => {
    const layout = layoutOf(5);

    expect(findCurrentPage(layout, 0, 150)).toBe(1);
    expect(findCurrentPage(layout, 140, 150)).toBe(1);
    expect(findCurrentPage(layout, 160, 150)).toBe(2);
  });

  test('al llegar al final es la última, aunque sea más baja', () => {
    const layout = layoutOf(3, [[3, LANDSCAPE]]);

    expect(findCurrentPage(layout, layout.totalHeight - 200, 200)).toBe(3);
    expect(findCurrentPage(layout, layout.totalHeight - 260, 200)).toBe(2);
  });

  test('si el libro entra entero en pantalla, es la primera', () => {
    expect(findCurrentPage(layoutOf(2), 0, 2000)).toBe(1);
  });
});

describe('posición de lectura', () => {
  const viewportHeight = 150;

  test.each([0, 100, 160, 226, 500, 958])('vuelve al mismo scroll: %i', (scrollTop) => {
    const layout = layoutOf(5);

    const progress = getReadingProgress(layout, scrollTop, viewportHeight);

    expect(getScrollTop(layout, progress, viewportHeight)).toBeCloseTo(scrollTop);
  });

  test('es negativa si la página actual empieza más abajo', () => {
    // La página 2 empieza en 236.
    expect(getReadingProgress(layoutOf(5), 186, viewportHeight)).toEqual({
      lastPage: 2,
      lastPosition: -0.25,
    });
  });

  test('sirve con otro ancho de página', () => {
    const wide = layoutOf(5, [], 200);

    expect(getScrollTop(wide, { lastPage: 3, lastPosition: 0.5 }, viewportHeight)).toBe(
      wide.tops[2]! + 200,
    );
  });

  test('deja un margen antes del lugar al que se salta', () => {
    const layout = layoutOf(5);

    expect(getScrollTop(layout, { lastPage: 3, lastPosition: 0 }, viewportHeight, 70)).toBe(
      layout.tops[2]! - 70,
    );
    expect(getScrollTop(layout, { lastPage: 1, lastPosition: 0 }, viewportHeight, 70)).toBe(0);
  });

  test('nunca se pasa de los límites que acepta el servidor', () => {
    // Muchas páginas apaisadas entran enteras antes de la última.
    const layout = layoutOf(9, Array.from({ length: 9 }, (_, i) => [i + 1, LANDSCAPE]));

    expect(getReadingProgress(layout, layout.totalHeight - 500, 500)).toEqual({
      lastPage: 9,
      lastPosition: -1,
    });
  });

  test('no se pasa del final ni de la última página', () => {
    const layout = layoutOf(3);
    const end = layout.totalHeight - viewportHeight;

    expect(getScrollTop(layout, { lastPage: 3, lastPosition: 1 }, viewportHeight)).toBe(end);
    expect(getScrollTop(layout, { lastPage: 8, lastPosition: 0 }, 9999)).toBe(0);
  });
});

test('findTargetAt encuentra la página y la altura', () => {
  // Las páginas van de 18 a 218, de 236 a 436 y de 454 a 654.
  const layout = layoutOf(3);

  expect(findTargetAt(layout, 0)).toEqual({ page: 1, offset: 0 });
  expect(findTargetAt(layout, 286)).toEqual({ page: 2, offset: 0.25 });
  expect(findTargetAt(layout, 445)).toEqual({ page: 3, offset: 0 });
  expect(findTargetAt(layout, 9999)).toEqual({ page: 3, offset: 1 });
});

describe('moveScroll', () => {
  const viewportHeight = 150;
  const previous = layoutOf(5);

  test('compensa una corrección en una página de más arriba', () => {
    const next = layoutOf(5, [[1, LANDSCAPE]]);

    expect(moveScroll(previous, next, { scrollTop: 300, viewportHeight })).toBe(150);
  });

  test('no se mueve si cambia una página de más abajo', () => {
    const next = layoutOf(5, [[4, LANDSCAPE]]);

    expect(moveScroll(previous, next, { scrollTop: 300, viewportHeight })).toBe(300);
  });

  test('conserva el lugar dentro de la página cuando cambia el ancho', () => {
    const next = layoutOf(5, [], 200);

    // La mitad de la página 2.
    const scrollTop = previous.tops[1]! + 100;
    expect(moveScroll(previous, next, { scrollTop, viewportHeight })).toBe(next.tops[1]! + 200);
  });

  test('conserva el lugar en el espacio entre dos páginas', () => {
    const next = layoutOf(5, [], 200);

    expect(moveScroll(previous, next, { scrollTop: 218 + 10, viewportHeight })).toBe(418 + 10);
  });

  test('sigue al principio o al final', () => {
    const next = layoutOf(5, [[5, LANDSCAPE]]);

    expect(moveScroll(previous, next, { scrollTop: 0, viewportHeight })).toBe(0);
    const scrollTop = previous.totalHeight - viewportHeight;
    expect(moveScroll(previous, next, { scrollTop, viewportHeight })).toBe(
      next.totalHeight - viewportHeight,
    );
  });
});
