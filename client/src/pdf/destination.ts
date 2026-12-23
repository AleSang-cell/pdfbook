/** Un lugar del libro al que se puede saltar. */
export interface PageTarget {
  page: number;
  /** Fracción del alto de la página, desde arriba. */
  offset: number;
}

export interface OutlineItem {
  title: string;
  /** Destino propio del PDF. Sin él, es solo un título que agrupa. */
  destination: unknown;
  /** Si el PDF pide mostrar abiertos los que tiene adentro. */
  isOpen: boolean;
  items: OutlineItem[];
}

interface RawOutlineItem {
  title: string;
  dest: unknown;
  count?: number | undefined;
  items: RawOutlineItem[];
}

export function toOutline(items: RawOutlineItem[] | null): OutlineItem[] {
  return (items ?? []).map(({ title, dest, count = 0, items: children }) => ({
    title: title.trim() || '(Sin título)',
    destination: dest,
    isOpen: count > 0,
    items: toOutline(children),
  }));
}

/** Dónde está `top` en cada tipo de destino que lo tiene: [página, tipo, ...parámetros]. */
const TOP_INDEX: Record<string, number> = { XYZ: 3, FitH: 2, FitBH: 2, FitR: 5 };

/** La altura del destino en coordenadas del PDF, o `null` si apunta a la página entera. */
export function getDestinationTop(destination: unknown[]) {
  const type = (destination[1] as { name?: string } | null | undefined)?.name ?? '';
  const top = destination[TOP_INDEX[type] ?? -1];
  return typeof top === 'number' ? top : null;
}
