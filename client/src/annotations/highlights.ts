import type { Annotation, CreateAnnotationInput, HighlightColor, Rect } from '@pdfbook/shared';

export type Highlight = Extract<Annotation, { type: 'highlight' }>;

/** Para volver a crear un subrayado tal como está, con el mismo `id`. */
export function toHighlightInput({
  id,
  type,
  page,
  color,
  text,
  rects,
  note,
}: Highlight): CreateAnnotationInput {
  return { id, type, page, color, text, rects, note };
}

export const COLOR_LABELS: [HighlightColor, string][] = [
  ['important', 'Importante'],
  ['definition', 'Definición'],
  ['example', 'Ejemplo'],
  ['doubt', 'Duda'],
  ['review', 'Para repasar'],
];

/**
 * En el orden en que se dibujan: los más cortos van arriba, para que uno largo no los tape. A igual
 * largo, el más nuevo.
 */
export function groupHighlightsByPage(annotations: readonly Annotation[]) {
  const pages = new Map<number, Highlight[]>();
  for (const annotation of annotations) {
    if (annotation.type !== 'highlight') continue;
    const highlights = pages.get(annotation.page);
    if (highlights) highlights.push(annotation);
    else pages.set(annotation.page, [annotation]);
  }
  for (const highlights of pages.values()) {
    highlights.sort((a, b) => b.text.length - a.text.length);
  }
  return pages;
}

function isCenterInside(inner: Rect, outer: Rect) {
  const x = inner.x + inner.width / 2;
  const y = inner.y + inner.height / 2;
  return (
    x >= outer.x &&
    x <= outer.x + outer.width &&
    y >= outer.y &&
    y <= outer.y + outer.height
  );
}

/**
 * El que ya cubre esa misma selección en la página. Las posiciones no se comparan exactas: varían un
 * poco con el zoom, o si se seleccionó también el espacio del final.
 */
export function findSameHighlight(
  highlights: readonly Highlight[],
  { text, rects }: { text: string; rects: Rect[] },
) {
  return highlights.findLast(
    (highlight) => highlight.text === text && isCenterInside(rects[0]!, highlight.rects[0]!),
  );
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
