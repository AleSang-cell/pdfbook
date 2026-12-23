import type { Annotation, HighlightColor } from '@pdfbook/shared';
import { expect, test } from 'vitest';
import {
  filterByColor,
  filterByType,
  getEmptyMessage,
  groupByPage,
  listAnnotations,
  NO_FILTER,
  type AnnotationFilter,
} from '../src/annotations/annotation-list';

const highlight = (id: string, page: number, y: number, color: HighlightColor, note = '') =>
  ({ id, type: 'highlight', page, color, note: note || null, rects: [{ x: 10, y }] }) as Annotation;

const annotations = [
  highlight('abajo', 2, 60, 'doubt', '¿Por qué?'),
  highlight('arriba', 2, 20, 'important'),
  { id: 'suelta', type: 'page_note', page: 2, note: 'Releer' } as Annotation,
  { id: 'marcador', type: 'bookmark', page: 2 } as Annotation,
  highlight('primera', 1, 90, 'doubt'),
];
const list = (filter: Partial<AnnotationFilter> = {}) =>
  listAnnotations(annotations, { ...NO_FILTER, ...filter }).map(({ id }) => id);

test('van en el orden del libro, y en cada página primero lo que es de toda la página', () => {
  expect(list()).toEqual(['primera', 'marcador', 'suelta', 'arriba', 'abajo']);
});

test('filtra por tipo: las notas son las sueltas y los subrayados con nota', () => {
  expect(list({ type: 'highlights' })).toEqual(['primera', 'arriba', 'abajo']);
  expect(list({ type: 'notes' })).toEqual(['suelta', 'abajo']);
  expect(list({ type: 'bookmarks' })).toEqual(['marcador']);
});

test('un color muestra solo subrayados, y se combina con las notas', () => {
  expect(list({ color: 'doubt' })).toEqual(['primera', 'abajo']);
  expect(list({ type: 'notes', color: 'doubt' })).toEqual(['abajo']);
});

test('elegir el mismo color lo quita, y no se combina con los marcadores', () => {
  const doubt = filterByColor(NO_FILTER, 'doubt');
  expect(doubt).toEqual({ type: 'all', color: 'doubt' });
  expect(filterByColor(doubt, 'doubt')).toEqual(NO_FILTER);
  const bookmarks = filterByType(doubt, 'bookmarks');
  expect(bookmarks).toEqual({ type: 'bookmarks', color: null });
  expect(filterByColor(bookmarks, 'review')).toEqual({ type: 'all', color: 'review' });
});

test('la que se está editando no desaparece aunque ya no cumpla el filtro', () => {
  const filter = { ...NO_FILTER, color: 'doubt' as const };
  const ids = listAnnotations(annotations, filter, 'arriba').map(({ id }) => id);
  expect(ids).toEqual(['primera', 'arriba', 'abajo']);
});

test('se separa por página, sin perder el orden', () => {
  const pages = groupByPage(listAnnotations(annotations, NO_FILTER));
  expect(pages.map(([page, list]) => [page, list.map(({ id }) => id)])).toEqual([
    [1, ['primera']],
    [2, ['marcador', 'suelta', 'arriba', 'abajo']],
  ]);
});

test('distingue un libro sin anotaciones de un filtro sin resultados', () => {
  expect(getEmptyMessage([])).toContain('Todavía no hay');
  expect(getEmptyMessage(annotations)).toContain('con ese filtro');
});
