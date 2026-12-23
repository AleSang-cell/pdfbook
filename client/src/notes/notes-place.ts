import type { Annotation } from '@pdfbook/shared';
import type { AnnotationFilter } from '../annotations/annotation-list';
import type { PageTarget } from '../pdf/destination';

/** Cómo estaba la vista de Notas, para volver igual. */
export interface NotesPlace {
  filter: AnnotationFilter;
  /** La que se abrió en el lector. */
  annotationId: string | null;
}

/** Va en el estado de la navegación: así, "atrás" también la encuentra. */
export const toNotesState = (place: NotesPlace) => ({ notes: place });

/** `null` si no se viene de la vista de Notas. */
export function readNotesPlace(state: unknown) {
  return (state as { notes?: NotesPlace } | null)?.notes ?? null;
}

export const getNotesPath = (bookId: string) => `/books/${bookId}/notes`;

/** En la dirección, para que también sirva en otra pestaña. */
export const getAnnotationPath = (bookId: string, annotationId: string) =>
  `/books/${bookId}?annotation=${annotationId}`;

/** Un subrayado, a su altura. Lo demás es de toda la página. */
export function getAnnotationTarget(annotation: Annotation): PageTarget {
  const offset = annotation.type === 'highlight' ? annotation.rects[0]!.y / 100 : 0;
  return { page: annotation.page, offset };
}
