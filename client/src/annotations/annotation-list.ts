import type { Annotation, HighlightColor } from '@pdfbook/shared';
import type { PageTarget } from '../pdf/destination';
import { COLOR_LABELS } from './highlights';

export type TypeFilter = 'all' | 'highlights' | 'notes' | 'bookmarks';

export interface AnnotationFilter {
  type: TypeFilter;
  /** Solo los subrayados tienen color. */
  color: HighlightColor | null;
}

export const NO_FILTER: AnnotationFilter = { type: 'all', color: null };

/** Un marcador no tiene color: elegir uno de los dos filtros quita el otro. */
export function filterByType({ color }: AnnotationFilter, type: TypeFilter): AnnotationFilter {
  return { type, color: type === 'bookmarks' ? null : color };
}

/** Elegir de nuevo el mismo color lo quita. */
export function filterByColor(filter: AnnotationFilter, color: HighlightColor): AnnotationFilter {
  return {
    type: filter.type === 'bookmarks' ? 'all' : filter.type,
    color: filter.color === color ? null : color,
  };
}

function matches(annotation: Annotation, { type, color }: AnnotationFilter) {
  if (color && !(annotation.type === 'highlight' && annotation.color === color)) return false;
  if (type === 'highlights') return annotation.type === 'highlight';
  if (type === 'bookmarks') return annotation.type === 'bookmark';
  // Las sueltas y los subrayados con nota.
  if (type === 'notes') return annotation.type !== 'bookmark' && !!annotation.note;
  return true;
}

/** Lo que es de toda la página va antes que sus subrayados. */
function getPlace(annotation: Annotation) {
  if (annotation.type === 'bookmark') return { x: 0, y: -2 };
  if (annotation.type === 'page_note') return { x: 0, y: -1 };
  return annotation.rects[0]!;
}

/** Las que cumplen el filtro, en el orden del libro. */
export function listAnnotations(annotations: readonly Annotation[], filter: AnnotationFilter) {
  return annotations
    .filter((annotation) => matches(annotation, filter))
    .sort((a, b) => {
      const placeA = getPlace(a);
      const placeB = getPlace(b);
      return a.page - b.page || placeA.y - placeB.y || placeA.x - placeB.x;
    });
}

/** Adónde ir para verla: un subrayado, a su altura. Lo demás es de toda la página. */
export function getAnnotationTarget(annotation: Annotation): PageTarget {
  const offset = annotation.type === 'highlight' ? annotation.rects[0]!.y / 100 : 0;
  return { page: annotation.page, offset };
}

export function getAnnotationLabel(annotation: Annotation) {
  if (annotation.type === 'bookmark') return 'Marcador';
  if (annotation.type === 'page_note') return 'Nota de la página';
  return COLOR_LABELS.find(([color]) => color === annotation.color)![1];
}

/** Lo que se muestra cuando la lista queda vacía. */
export function getEmptyMessage(annotations: readonly Annotation[]) {
  return annotations.length === 0
    ? 'Todavía no hay anotaciones en este libro.'
    : 'No hay anotaciones con ese filtro.';
}
