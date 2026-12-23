import type { Box } from '../pdf/selected-text';

const GAP = 10;
const EDGE = 8;

interface MenuPositionOptions {
  /** El primer renglón y el último de lo que se eligió. */
  first: Box;
  last: Box;
  /** La parte visible, sin lo que tapa la barra. */
  view: Box;
  width: number;
  height: number;
}

/** Arriba del texto o, si no entra, abajo. `null` si el texto no está a la vista. */
export function getMenuPosition({ first, last, view, width, height }: MenuPositionOptions) {
  if (last.bottom < view.top || first.top > view.bottom) return null;

  const fitsAbove = first.top - GAP - height >= view.top + EDGE;
  const line = fitsAbove ? first : last;
  // Si tampoco entra abajo, queda sobre el texto.
  const top = fitsAbove
    ? first.top - GAP - height
    : Math.min(last.bottom + GAP, view.bottom - EDGE - height);
  const center = (line.left + line.right) / 2;
  const left = Math.max(
    view.left + EDGE,
    Math.min(center - width / 2, view.right - EDGE - width),
  );
  return { left: Math.round(left), top: Math.round(top) };
}
