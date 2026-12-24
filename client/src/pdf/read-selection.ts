import type { Rect } from '@pdfbook/shared';
import { cleanSelectedText, groupLines, toPageRects, type Box } from './selected-text';

/** Lo seleccionado en una página. */
export interface PageSelection {
  page: number;
  text: string;
  /** Uno por renglón. */
  rects: Rect[];
}

/** La parte de `node` que está dentro de `range`, o `null`. */
function intersect(range: Range, node: Text) {
  if (!range.intersectsNode(node)) return null;
  const part = node.ownerDocument.createRange();
  part.selectNodeContents(node);
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) {
    part.setStart(range.startContainer, range.startOffset);
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) {
    part.setEnd(range.endContainer, range.endOffset);
  }
  return part.collapsed ? null : part;
}

function readLayer(layer: Element, ranges: Range[]) {
  let text = '';
  const boxes: Box[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof HTMLBRElement) {
      text += '\n';
    } else if (node instanceof Text) {
      for (const range of ranges) {
        const part = intersect(range, node);
        if (!part) continue;
        const content = part.toString();
        text += content;
        // De un fragmento por vez: los del rango entero repiten los de cada elemento que contiene.
        if (content.trim() !== '') boxes.push(...part.getClientRects());
      }
    }
  }
  return { text: cleanSelectedText(text), boxes };
}

/** Lo que se seleccionó del texto del libro, separado por página. `root` puede ser una sola. */
export function readSelection(root: Element): PageSelection[] {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed) return [];
  // Firefox puede partir la selección en varios rangos.
  const ranges = Array.from({ length: selection.rangeCount }, (_, index) =>
    selection.getRangeAt(index),
  );

  return [...root.querySelectorAll<HTMLElement>('.react-pdf__Page')].flatMap((element) => {
    const layer = element.querySelector('.textLayer');
    if (!layer || !ranges.some((range) => range.intersectsNode(layer))) return [];
    const { text, boxes } = readLayer(layer, ranges);
    const rects = toPageRects(groupLines(boxes), element.getBoundingClientRect());
    if (text === '' || rects.length === 0) return [];
    return [{ page: Number(element.dataset.pageNumber), text, rects }];
  });
}
