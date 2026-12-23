import type { Box } from '../pdf/selected-text';

const GAP = 10;
const EDGE = 8;
/** Entre la página y lo que va en el margen. */
const MARGIN_GAP = 20;

interface NotePositionOptions {
  /** El primer renglón y el último del subrayado. */
  first: Box;
  last: Box;
  /** La parte visible, sin lo que tapa la barra. */
  view: Box;
  pageRight: number;
  width: number;
  height: number;
}

/** Al lado de la página o, si no entra, abajo del texto o arriba. Nunca sale de la pantalla. */
export function getNotePosition({
  first,
  last,
  view,
  pageRight,
  width,
  height,
}: NotePositionOptions) {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const maxLeft = view.right - EDGE - width;
  const maxTop = view.bottom - EDGE - height;
  const minTop = view.top + EDGE;

  const beside = pageRight + MARGIN_GAP;
  if (beside <= maxLeft) {
    return { left: Math.round(beside), top: Math.round(clamp(first.top, minTop, maxTop)) };
  }
  const below = last.bottom + GAP;
  const above = first.top - GAP - height;
  const top = below > maxTop && above >= minTop ? above : below;
  return {
    left: Math.round(clamp(last.left, view.left + EDGE, maxLeft)),
    top: Math.round(clamp(top, minTop, maxTop)),
  };
}

const MAX_WIDTH = 190;
/** Con menos lugar, las palabras no entran. */
const MIN_WIDTH = 130;
const MAX_LINES = 4;
/** Los mismos que en `styles.css`. */
const LINE_HEIGHT = 24;
const TEXT_TOP = 10;
const ICON_SIZE = 24;
const ICON_GAP = 4;

export interface MarginNoteAnchor {
  /** Donde empieza el subrayado. */
  top: number;
  pageRight: number;
}

export interface MarginNotePlace {
  left: number;
  top: number;
  /** `null` si va solo el ícono. */
  text: { width: number; lines: number } | null;
}

/**
 * Ubica las notas en el margen, ordenadas de arriba hacia abajo. Cada una se corta antes de la
 * siguiente. Si no le queda ni un renglón, va solo el ícono.
 */
export function placeMarginNotes(
  anchors: MarginNoteAnchor[],
  { viewWidth, bottom }: { viewWidth: number; bottom: number },
): MarginNotePlace[] {
  let freeTop = 0;
  return anchors.map((anchor, index) => {
    const { pageRight } = anchor;
    const top = Math.round(Math.max(anchor.top, freeTop));
    const next = anchors[index + 1]?.top ?? bottom;
    const width = Math.min(MAX_WIDTH, viewWidth - EDGE - MARGIN_GAP - pageRight);
    const lines = Math.min(MAX_LINES, Math.floor((next - GAP - top - TEXT_TOP) / LINE_HEIGHT));
    if (width >= MIN_WIDTH && lines >= 1) {
      return { left: pageRight + MARGIN_GAP, top, text: { width, lines } };
    }
    freeTop = top + ICON_SIZE + ICON_GAP;
    const left = Math.min(pageRight + MARGIN_GAP, viewWidth - ICON_SIZE);
    return { left, top, text: null };
  });
}
