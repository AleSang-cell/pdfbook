import type { ReadingProgress } from '@pdfbook/shared';
import type { PageSize } from '../pdf/page-size';

/** La barra va por encima de las páginas: al ocultarse no las mueve. */
export const BAR_HEIGHT = 52;
/** Espacio entre páginas, y antes de la primera y después de la última. */
export const PAGE_GAP = 18;
const PAGE_MAX_WIDTH = 900;
const SIDE_MARGIN = 24;

/** Posición vertical de cada página, en píxeles. La página 1 es el índice 0. */
export interface PageLayout {
  pageWidth: number;
  tops: number[];
  heights: number[];
  totalHeight: number;
}

/** Ajuste al ancho, con un tope para que las líneas no queden larguísimas. */
export function getPageWidth(availableWidth: number) {
  return Math.max(1, Math.min(PAGE_MAX_WIDTH, Math.floor(availableWidth) - 2 * SIDE_MARGIN));
}

interface PageLayoutOptions {
  pageCount: number;
  pageWidth: number;
  /** Espacio libre arriba de todo, además del que hay entre páginas. */
  topInset: number;
  /** Las páginas ya cargadas. */
  knownSizes: ReadonlyMap<number, PageSize>;
  /** Para las demás. Medirlas todas al abrir sería lento en un libro largo. */
  estimatedSize: PageSize;
}

export function createPageLayout({
  pageCount,
  pageWidth,
  topInset,
  knownSizes,
  estimatedSize,
}: PageLayoutOptions): PageLayout {
  const tops: number[] = [];
  const heights: number[] = [];
  let top = topInset + PAGE_GAP;
  for (let page = 1; page <= pageCount; page += 1) {
    const { width, height } = knownSizes.get(page) ?? estimatedSize;
    const pageHeight = (pageWidth * height) / width;
    tops.push(top);
    heights.push(pageHeight);
    top += pageHeight + PAGE_GAP;
  }
  return { pageWidth, tops, heights, totalHeight: top };
}

/** La última página que empieza en `y` o antes, o la primera si no hay ninguna. */
function findPageAt({ tops }: PageLayout, y: number) {
  let low = 0;
  let high = tops.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (tops[middle]! <= y) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

/** Las páginas que hay entre dos alturas. */
export function findPagesBetween(layout: PageLayout, from: number, to: number) {
  const first = findPageAt(layout, from);
  const last = findPageAt(layout, to);
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** La página que ocupa más espacio en pantalla. */
export function findCurrentPage(layout: PageLayout, scrollTop: number, viewportHeight: number) {
  const bottom = scrollTop + viewportHeight;
  // Si la última es más baja que la anterior, nunca ocuparía más espacio y no se llegaría al final.
  if (scrollTop > 0 && bottom >= layout.totalHeight - 1) return layout.tops.length;

  let currentPage = 1;
  let largestSpace = 0;
  for (const page of findPagesBetween(layout, scrollTop, bottom)) {
    const top = layout.tops[page - 1]!;
    const space = Math.min(bottom, top + layout.heights[page - 1]!) - Math.max(scrollTop, top);
    if (space > largestSpace) {
      currentPage = page;
      largestSpace = space;
    }
  }
  return currentPage;
}

/** La posición que se guarda para retomar. Sirve con cualquier ancho de página. */
export function getReadingProgress(
  layout: PageLayout,
  scrollTop: number,
  viewportHeight: number,
): ReadingProgress {
  const lastPage = findCurrentPage(layout, scrollTop, viewportHeight);
  const position = (scrollTop - layout.tops[lastPage - 1]!) / layout.heights[lastPage - 1]!;
  return { lastPage, lastPosition: Math.min(1, Math.max(-1, position)) };
}

/** El scroll que corresponde a una posición, dejando `margin` píxeles antes de ella. */
export function getScrollTop(
  { tops, heights, totalHeight }: PageLayout,
  { lastPage, lastPosition }: ReadingProgress,
  viewportHeight: number,
  margin = 0,
) {
  const index = Math.min(lastPage, tops.length) - 1;
  const scrollTop = tops[index]! + lastPosition * heights[index]! - margin;
  return Math.max(0, Math.min(scrollTop, totalHeight - viewportHeight));
}

interface ScrollPosition {
  scrollTop: number;
  viewportHeight: number;
}

/** El scroll que deja a la vista lo mismo que antes de que cambiaran los tamaños. */
export function moveScroll(
  previous: PageLayout,
  next: PageLayout,
  { scrollTop, viewportHeight }: ScrollPosition,
) {
  if (scrollTop <= 0) return 0;
  // Quien fue hasta el final sigue en el final.
  if (scrollTop + viewportHeight >= previous.totalHeight - 1) {
    return Math.max(0, next.totalHeight - viewportHeight);
  }

  const index = findPageAt(previous, scrollTop) - 1;
  const offset = scrollTop - previous.tops[index]!;
  const previousHeight = previous.heights[index]!;
  // Antes de la página o en el espacio que le sigue, que mide siempre lo mismo.
  if (offset < 0) return next.tops[index]! + offset;
  if (offset > previousHeight) {
    return next.tops[index]! + next.heights[index]! + (offset - previousHeight);
  }
  return next.tops[index]! + (offset / previousHeight) * next.heights[index]!;
}
