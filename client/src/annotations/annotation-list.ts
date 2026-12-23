import type { Annotation, HighlightColor } from '@pdfbook/shared';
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
export function listAnnotations(
  annotations: readonly Annotation[],
  filter: AnnotationFilter,
  /** Una que se muestra igual, porque se está editando. */
  editedId: string | null = null,
) {
  return annotations
    .filter((annotation) => annotation.id === editedId || matches(annotation, filter))
    .sort((a, b) => {
      const placeA = getPlace(a);
      const placeB = getPlace(b);
      return a.page - b.page || placeA.y - placeB.y || placeA.x - placeB.x;
    });
}

/** La lista ya ordenada, separada por página. */
export function groupByPage(list: readonly Annotation[]) {
  const pages = new Map<number, Annotation[]>();
  for (const annotation of list) {
    const current = pages.get(annotation.page);
    if (current) current.push(annotation);
    else pages.set(annotation.page, [annotation]);
  }
  return [...pages];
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
