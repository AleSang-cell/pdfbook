/** El texto de una página, tal como queda en su capa de texto. */
export interface PageText {
  text: string;
  /** Dónde empieza cada fragmento y a qué altura está, como fracción del alto de la página. */
  fragments: { start: number; top: number }[];
}

interface TextItem {
  str: string;
  hasEOL: boolean;
}

/** Los renglones terminan en `\n`, igual que los `<br>` que lee `readTextLayer`. */
export function joinTextItems<T extends TextItem>(
  items: T[],
  getTop: (item: T) => number,
): PageText {
  let text = '';
  const fragments: PageText['fragments'] = [];
  for (const item of items) {
    if (item.str) fragments.push({ start: text.length, top: getTop(item) });
    text += item.hasEOL ? `${item.str}\n` : item.str;
  }
  return { text, fragments };
}

export function getTopAt({ fragments }: PageText, position: number) {
  return fragments.findLast(({ start }) => start <= position)?.top ?? 0;
}
