import type { Box } from './selected-text';

const getDistanceX = ({ left, right }: Box, x: number) => Math.max(left - x, x - right, 0);
const getDistanceY = ({ top, bottom }: Box, y: number) => Math.max(top - y, y - bottom, 0);

/** El más cercano en `x`. */
export function findNearestPart<T extends Box>(parts: readonly T[], x: number) {
  let nearest: T | undefined;
  for (const part of parts) {
    if (!nearest || getDistanceX(part, x) < getDistanceX(nearest, x)) nearest = part;
  }
  return nearest;
}

function findNearest<T extends Box>(lines: readonly T[], x: number, y: number) {
  let nearest: T | undefined;
  for (const line of lines) {
    const difference = nearest ? getDistanceY(line, y) - getDistanceY(nearest, y) : -1;
    const isCloser = nearest && getDistanceX(line, x) < getDistanceX(nearest, x);
    if (difference < 0 || (difference === 0 && isCloser)) nearest = line;
  }
  return nearest;
}

/** El renglón que corresponde a un punto donde no hay texto: el de esa altura, o el más cercano. */
export function findNearestLine<T extends Box>(lines: readonly T[], x: number, y: number) {
  const nearest = findNearest(lines, x, y);
  if (!nearest || getDistanceX(nearest, x) === 0) return nearest;
  // Debajo del final de una columna, a esa altura puede haber solo texto de la otra.
  const sameColumn = findNearest(lines.filter((line) => getDistanceX(line, x) === 0), x, y);
  const isOtherColumn =
    sameColumn && (sameColumn.right < nearest.left || sameColumn.left > nearest.right);
  return isOtherColumn ? sameColumn : nearest;
}
