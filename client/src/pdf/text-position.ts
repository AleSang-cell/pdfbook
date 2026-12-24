import { findNearestLine, findNearestPart } from './nearest-line';
import { groupLines, type Box, type Line } from './selected-text';

/** Un lugar del texto, como los de `Selection`. */
export interface TextPosition {
  node: Node;
  offset: number;
}

interface TextBox extends Box {
  node: Text;
}

/** Relativos a la capa, para que sirvan aunque se scrollee. */
function readLines(layer: Element) {
  const origin = layer.getBoundingClientRect();
  const range = document.createRange();
  const boxes: TextBox[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.trim() === '') continue;
    range.selectNodeContents(node);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    boxes.push({
      node,
      left: left - origin.left,
      top: top - origin.top,
      right: right - origin.left,
      bottom: bottom - origin.top,
    });
  }
  return groupLines(boxes);
}

/** Entre qué letras cae `x`, en píxeles de la ventana. */
function findOffset(node: Text, x: number) {
  const range = document.createRange();
  range.setStart(node, 0);
  let before = 0;
  let after = node.length;
  while (before < after) {
    const middle = Math.floor((before + after) / 2);
    range.setStart(node, middle);
    range.setEnd(node, middle + 1);
    const { left, right } = range.getBoundingClientRect();
    if (x > (left + right) / 2) before = middle + 1;
    else after = middle;
  }
  return before;
}

function findPageAt(root: Element, y: number) {
  let nearest: { layer: Element; distance: number } | undefined;
  for (const layer of root.querySelectorAll('.textLayer')) {
    const { top, bottom } = layer.getBoundingClientRect();
    const distance = Math.max(top - y, y - bottom, 0);
    if (!nearest || distance < nearest.distance) nearest = { layer, distance };
  }
  return nearest?.layer;
}

export const isOverText = (x: number, y: number) =>
  !!document.elementFromPoint(x, y)?.closest('.textLayer span');

/** Busca el texto más cercano a un punto. Sirve mientras no cambie el tamaño de las páginas. */
export function createTextFinder(root: Element) {
  const linesByLayer = new Map<Element, Line<TextBox>[]>();

  return (x: number, y: number): TextPosition | null => {
    const layer = findPageAt(root, y);
    if (!layer) return null;
    let lines = linesByLayer.get(layer);
    if (!lines) {
      lines = readLines(layer);
      // Puede estar cargándose.
      if (lines.length > 0) linesByLayer.set(layer, lines);
    }
    const { left, top } = layer.getBoundingClientRect();
    const line = findNearestLine(lines, x - left, y - top);
    const part = line && findNearestPart(line.parts, x - left);
    return part ? { node: part.node, offset: findOffset(part.node, x) } : null;
  };
}
