import type { Annotation } from '@pdfbook/shared';
import { expect, test } from 'vitest';
import { NO_FILTER } from '../src/annotations/annotation-list';
import { getAnnotationTarget, readNotesPlace, toNotesState } from '../src/notes/notes-place';

test('recuerda cómo estaba la vista solo si se viene de ella', () => {
  const place = { filter: { ...NO_FILTER, color: 'doubt' as const }, annotationId: 'una' };
  expect(readNotesPlace(toNotesState(place))).toEqual(place);
  expect(readNotesPlace(null)).toBeNull();
  expect(readNotesPlace({ otro: true })).toBeNull();
});

test('un subrayado se busca a su altura, y lo demás al principio de la página', () => {
  const rects = [{ x: 10, y: 25, width: 30, height: 2 }, { x: 10, y: 28, width: 5, height: 2 }];
  const highlight = { type: 'highlight', page: 3, rects } as Annotation;
  expect(getAnnotationTarget(highlight)).toEqual({ page: 3, offset: 0.25 });
  expect(getAnnotationTarget({ type: 'bookmark', page: 2 } as Annotation)).toEqual({ page: 2, offset: 0 });
});
