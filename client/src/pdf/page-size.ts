/** Tamaño de una página. Solo importa la proporción: la unidad depende de quién lo use. */
export interface PageSize {
  width: number;
  height: number;
}

// Más allá de esto, los navegadores dejan el canvas en blanco.
const CANVAS_MAX_SIDE = 16_384;
const CANVAS_MAX_AREA = 2 ** 25;

/** Píxeles del canvas por píxel de CSS: los de la pantalla, salvo en páginas gigantes. */
export function getCanvasPixelRatio({ width, height }: PageSize, screenPixelRatio: number) {
  return Math.min(
    screenPixelRatio,
    CANVAS_MAX_SIDE / Math.max(width, height),
    Math.sqrt(CANVAS_MAX_AREA / (width * height)),
  );
}
