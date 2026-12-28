import type { ReadingProgress, Rect, ZoomMode } from '@pdfbook/shared';
import type { PageTarget } from '../pdf/destination';
import type { PageSize } from '../pdf/page-size';
import type { Box } from '../pdf/selected-text';

/** La barra va por encima de las páginas: al ocultarse no las mueve. */
export const BAR_HEIGHT = 52;
/** Espacio entre páginas, y antes de la primera y después de la última. */
export const PAGE_GAP = 18;
const PAGE_MAX_WIDTH = 900;
const SIDE_MARGIN = 24;

/** Posición vertical de cada página, en píxeles. La página 1 es el índice 0. */
export interface PageLayout {
  zoom: ZoomMode;
  widths: number[];
  tops: number[];
  heights: number[];
  totalHeight: number;
}

interface PageLayoutOptions {
  pageCount: number;
  zoom: ZoomMode;
  viewportWidth: number;
  viewportHeight: number;
  /** Espacio libre arriba de todo, además del que hay entre páginas. */
  topInset: number;
  /** Las páginas ya cargadas. */
  knownSizes: ReadonlyMap<number, PageSize>;
  /** Para las demás. Medirlas todas al abrir sería lento en un libro largo. */
  estimatedSize: PageSize;
}

export function getPageWidth(
  { width, height }: PageSize,
  {
    zoom,
    viewportWidth,
    viewportHeight,
    topInset,
  }: Pick<PageLayoutOptions, 'zoom' | 'viewportWidth' | 'viewportHeight' | 'topInset'>,
) {
  const availableWidth = viewportWidth - 2 * SIDE_MARGIN;
  const availableHeight = viewportHeight - topInset - 2 * PAGE_GAP;
  const pageWidth =
    zoom === 'page'
      ? Math.min(availableWidth, (availableHeight * width) / height)
      : // Con un tope, para que las líneas no queden larguísimas.
        Math.min(availableWidth, PAGE_MAX_WIDTH);
  return Math.max(1, Math.floor(pageWidth));
}

export function createPageLayout({
  pageCount,
  knownSizes,
  estimatedSize,
  ...options
}: PageLayoutOptions): PageLayout {
  const widths: number[] = [];
  const tops: number[] = [];
  const heights: number[] = [];
  let top = options.topInset + PAGE_GAP;
  for (let page = 1; page <= pageCount; page += 1) {
    const size = knownSizes.get(page) ?? estimatedSize;
    const pageWidth = getPageWidth(size, options);
    // En píxeles enteros, para que el texto no se vea borroso.
    const pageHeight = Math.max(1, Math.round((pageWidth * size.height) / size.width));
    widths.push(pageWidth);
    tops.push(top);
    heights.push(pageHeight);
    top += pageHeight + PAGE_GAP;
  }
  return { zoom: options.zoom, widths, tops, heights, totalHeight: top };
}

/** Un punto de una página, en porcentajes. */
export interface PagePoint {
  page: number;
  x: number;
  y: number;
}

/** Lo que se está viendo del scroll. */
export interface PageView {
  layout: PageLayout;
  scrollTop: number;
  width: number;
  height: number;
}

/** Las páginas van centradas. */
export function getPageLeft({ widths }: PageLayout, page: number, viewportWidth: number) {
  return Math.max(0, Math.round((viewportWidth - widths[page - 1]!) / 2));
}

/** Pasa una posición de una página, en porcentajes, a píxeles dentro del scroll. */
export function getRectBox({ layout, width }: PageView, page: number, rect: Rect): Box {
  const pageWidth = layout.widths[page - 1]!;
  const pageHeight = layout.heights[page - 1]!;
  const left = getPageLeft(layout, page, width) + (rect.x / 100) * pageWidth;
  const top = layout.tops[page - 1]! + (rect.y / 100) * pageHeight;
  return {
    left,
    top,
    right: left + (rect.width / 100) * pageWidth,
    bottom: top + (rect.height / 100) * pageHeight,
  };
}

/** La parte visible, sin lo que tapa la barra. */
export function getVisibleBox({ scrollTop, width, height }: PageView): Box {
  return { left: 0, top: scrollTop + BAR_HEIGHT, right: width, bottom: scrollTop + height };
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

/** El lugar que hay a la altura `y`. Entre dos páginas, el principio de la segunda. */
export function findTargetAt({ tops, heights }: PageLayout, y: number): PageTarget {
  let index = Math.max(0, tops.findLastIndex((top) => top <= y));
  if (y > tops[index]! + heights[index]! && index < tops.length - 1) index += 1;
  const offset = (y - tops[index]!) / heights[index]!;
  return { page: index + 1, offset: Math.min(1, Math.max(0, offset)) };
}

interface ScrollPosition {
  scrollTop: number;
  viewportHeight: number;
}

/** Hacia la página siguiente o hacia la anterior. */
export type PageStep = 1 | -1;

/**
 * La página más cercana en esa dirección cuyo principio todavía no está en su lugar, o `null`. Mira
 * el scroll y no la página actual: la siguiente puede ser ya la que más se ve, y se saltearía.
 */
export function findPageStep(
  layout: PageLayout,
  { scrollTop, viewportHeight }: ScrollPosition,
  step: PageStep,
  margin = 0,
) {
  const isAhead = (_: number, index: number) => {
    const start = { lastPage: index + 1, lastPosition: 0 };
    const distance = getScrollTop(layout, start, viewportHeight, margin) - scrollTop;
    // El navegador puede redondear el scroll.
    return distance * step > 1;
  };
  const index = step === 1 ? layout.tops.findIndex(isAhead) : layout.tops.findLastIndex(isAhead);
  return index === -1 ? null : index + 1;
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
