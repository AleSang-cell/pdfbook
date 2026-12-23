import type { Annotation, CreateAnnotationInput, Rect } from '@pdfbook/shared';
import type { Highlight } from './highlights';

/** Una nota suelta: es de la página, no de un texto. */
export type PageNote = Extract<Annotation, { type: 'page_note' }>;
/** Las que pueden tener una nota. */
export type Notable = Highlight | PageNote;

export function isNotable(annotation: Annotation | undefined): annotation is Notable {
  return annotation?.type === 'highlight' || annotation?.type === 'page_note';
}

/** Para volver a crear una anotación tal como está, con el mismo `id`. */
export function toCreateInput(annotation: Notable): CreateAnnotationInput {
  const { id, page, note } = annotation;
  if (annotation.type === 'page_note') return { id, type: 'page_note', page, note: note ?? '' };
  const { color, text, rects } = annotation;
  return { id, type: 'highlight', page, color, text, rects, note };
}

/** Todavía no se guarda: hace falta que tenga texto. */
export function createPageNoteDraft(page: number): PageNote {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), type: 'page_note', page, note: '', createdAt: now, updatedAt: now };
}

/** Las notas sueltas van arriba de la página, del lado del margen. */
const PAGE_TOP: Rect = { x: 100, y: 0, width: 0, height: 0 };

/** Al lado de qué va la nota: el primer renglón y el último del subrayado, en porcentajes. */
export function getNoteAnchor(annotation: Notable) {
  if (annotation.type === 'page_note') return { first: PAGE_TOP, last: PAGE_TOP };
  return { first: annotation.rects[0]!, last: annotation.rects.at(-1)! };
}

/** Lo que dice el aviso para deshacer. */
export function getDeletedMessage({ type, note }: Notable) {
  if (type === 'page_note') return 'Borraste la nota.';
  return note ? 'Borraste el subrayado y su nota.' : 'Borraste el subrayado.';
}
