import type { Annotation, HighlightColor } from '@pdfbook/shared';

export type Highlight = Extract<Annotation, { type: 'highlight' }>;

export const COLOR_LABELS: [HighlightColor, string][] = [
  ['important', 'Importante'],
  ['definition', 'Definición'],
  ['example', 'Ejemplo'],
  ['doubt', 'Duda'],
  ['review', 'Para repasar'],
];

export function groupHighlightsByPage(annotations: readonly Annotation[]) {
  const pages = new Map<number, Highlight[]>();
  for (const annotation of annotations) {
    if (annotation.type !== 'highlight') continue;
    const highlights = pages.get(annotation.page);
    if (highlights) highlights.push(annotation);
    else pages.set(annotation.page, [annotation]);
  }
  return pages;
}

/** El que está en ese punto de la página, en porcentajes. Si hay varios, el que se ve arriba. */
export function findHighlightAt(highlights: readonly Highlight[], x: number, y: number) {
  return highlights.findLast(({ rects }) =>
    rects.some(
      (rect) =>
        x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height,
    ),
  );
}
