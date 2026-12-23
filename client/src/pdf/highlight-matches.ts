import { findMatches, foldText, getOriginalRange } from './fold-text';

// Los colores están en styles.css. Se pintan con rangos, sin tocar los elementos de la capa de texto.
const ALL_MATCHES = 'search-match';
const ACTIVE_MATCH = 'search-active-match';

function getHighlight(name: string) {
  // En un navegador que no lo soporta, la búsqueda igual salta a cada resultado.
  if (typeof Highlight === 'undefined' || !CSS.highlights) return null;
  let highlight = CSS.highlights.get(name);
  if (!highlight) {
    highlight = new Highlight();
    if (name === ACTIVE_MATCH) highlight.priority = 1;
    CSS.highlights.set(name, highlight);
  }
  return highlight;
}

interface TextNode {
  node: Text;
  start: number;
}

/** Arma el mismo texto que `joinTextItems`, para que las coincidencias sean las mismas. */
function readTextLayer(layer: Element) {
  let text = '';
  const nodes: TextNode[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text) {
      nodes.push({ node, start: text.length });
      text += node.data;
    } else if (node instanceof HTMLBRElement) {
      text += '\n';
    }
  }
  return { text, nodes };
}

function setBoundary(range: Range, nodes: TextNode[], position: number, side: 'start' | 'end') {
  // Un final justo entre dos fragmentos es del primero.
  const found = nodes.findLast(({ start }) =>
    side === 'start' ? start <= position : start < position,
  );
  if (!found) return;
  const offset = Math.min(position - found.start, found.node.length);
  if (side === 'start') range.setStart(found.node, offset);
  else range.setEnd(found.node, offset);
}

/** Pinta las coincidencias de una página. Devuelve cómo despintarlas. */
export function highlightMatches(layer: Element, query: string, activeIndex: number | null) {
  const allMatches = getHighlight(ALL_MATCHES);
  const activeMatch = getHighlight(ACTIVE_MATCH);
  if (!allMatches || !activeMatch) return () => {};

  const { text, nodes } = readTextLayer(layer);
  const folded = foldText(text);
  const ranges = findMatches(folded, query).map((at, index) => {
    const { start, end } = getOriginalRange(folded, at, query.length);
    const range = document.createRange();
    setBoundary(range, nodes, start, 'start');
    setBoundary(range, nodes, end, 'end');
    (index === activeIndex ? activeMatch : allMatches).add(range);
    return range;
  });

  return () => {
    for (const range of ranges) {
      allMatches.delete(range);
      activeMatch.delete(range);
    }
  };
}
