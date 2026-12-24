import type { Rect } from '@pdfbook/shared';

/** Une los renglones con la misma regla que la búsqueda (`foldText`), sin tocar las letras. */
export function cleanSelectedText(text: string) {
  return text
    .replace(/\u00ad\n?/g, '')
    .replace(/(?<=\p{L})[-\u2010]\n(?=\p{L})/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Un renglón, con los fragmentos que lo forman. */
export interface Line<T extends Box> extends Box {
  parts: T[];
}

/**
 * Un renglón del PDF puede venir partido en muchos fragmentos: los une. Dos fragmentos a la misma
 * altura pero separados son de columnas distintas.
 */
export function groupLines<T extends Box>(boxes: T[]) {
  const lines: Line<T>[] = [];
  for (const box of boxes) {
    const line = lines.at(-1);
    if (line && isSameLine(line, box)) {
      line.parts.push(box);
      line.left = Math.min(line.left, box.left);
      line.top = Math.min(line.top, box.top);
      line.right = Math.max(line.right, box.right);
      line.bottom = Math.max(line.bottom, box.bottom);
    } else {
      // Un `DOMRect` no se puede copiar con `...`: sus campos son del prototipo.
      const { left, top, right, bottom } = box;
      lines.push({ left, top, right, bottom, parts: [box] });
    }
  }
  return lines;
}

function isSameLine(line: Box, box: Box) {
  const lowest = Math.min(line.bottom - line.top, box.bottom - box.top);
  const overlap = Math.min(line.bottom, box.bottom) - Math.max(line.top, box.top);
  const gap = Math.max(box.left - line.right, line.left - box.right);
  return overlap > lowest / 2 && gap <= line.bottom - line.top;
}

const toPercent = (value: number, total: number) =>
  Math.round(Math.min(1, Math.max(0, value / total)) * 100_000) / 1000;

/** Los pasa a porcentajes de la página, y descarta lo que haya quedado afuera. */
export function toPageRects(boxes: Box[], page: Box): Rect[] {
  const pageWidth = page.right - page.left;
  const pageHeight = page.bottom - page.top;
  return boxes.flatMap((box) => {
    const x = toPercent(box.left - page.left, pageWidth);
    const y = toPercent(box.top - page.top, pageHeight);
    const width = Math.round((toPercent(box.right - page.left, pageWidth) - x) * 1000) / 1000;
    const height = Math.round((toPercent(box.bottom - page.top, pageHeight) - y) * 1000) / 1000;
    return width > 0 && height > 0 ? [{ x, y, width, height }] : [];
  });
}
