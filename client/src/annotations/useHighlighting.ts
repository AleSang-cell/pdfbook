import type { Annotation, HighlightColor, Rect } from '@pdfbook/shared';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { PageSelection } from '../pdf/read-selection';
import type { PagePoint } from '../reader/page-layout';
import { findHighlightAt, groupHighlightsByPage } from './highlights';
import { useTextSelection } from './useTextSelection';

interface PagePlace {
  page: number;
  rect: Rect;
}

/** Lo que muestra el menú: texto recién seleccionado o un subrayado que ya existe. */
export interface HighlightTarget {
  /** `null` si es texto recién seleccionado. */
  id: string | null;
  text: string;
  first: PagePlace;
  last: PagePlace;
}

function toTarget(id: string | null, parts: PageSelection[]): HighlightTarget | null {
  const first = parts[0];
  const last = parts.at(-1);
  if (!first || !last) return null;
  return {
    id,
    text: parts.map(({ text }) => text).join(' '),
    first: { page: first.page, rect: first.rects[0]! },
    last: { page: last.page, rect: last.rects.at(-1)! },
  };
}

interface UseHighlightingOptions {
  root: RefObject<HTMLElement | null>;
  annotations: readonly Annotation[];
  /** Los libros sin texto no se pueden subrayar. */
  isEnabled: boolean;
  onHighlight: (parts: PageSelection[], color: HighlightColor) => void;
  onDelete: (id: string) => void;
}

export function useHighlighting({
  root,
  annotations,
  isEnabled,
  onHighlight,
  onDelete,
}: UseHighlightingOptions) {
  const highlightsByPage = useMemo(() => groupHighlightsByPage(annotations), [annotations]);
  const selection = useTextSelection(root, isEnabled);
  const [lastColor, setLastColor] = useState<HighlightColor>('important');
  const [activeId, setActiveId] = useState<string | null>(null);

  // Cualquier clic afuera del menú lo cierra. Si es en un subrayado, después abre el suyo.
  useEffect(() => {
    if (activeId === null) return;
    const handlePointerDown = ({ target }: PointerEvent) => {
      if (!(target instanceof Element && target.closest('.highlight-menu'))) setActiveId(null);
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, [activeId]);

  const findAt = ({ page, x, y }: PagePoint) =>
    findHighlightAt(highlightsByPage.get(page) ?? [], x, y);

  function getTarget() {
    if (selection.parts.length > 0) return toTarget(null, selection.parts);
    const active = annotations.find(({ id }) => id === activeId);
    return active?.type === 'highlight' ? toTarget(active.id, [active]) : null;
  }

  return {
    highlightsByPage,
    lastColor,
    target: getTarget(),
    hasHighlightAt: (point: PagePoint) => findAt(point) !== undefined,
    openAt: (point: PagePoint) => setActiveId(findAt(point)?.id ?? null),
    /** Devuelve `false` si no hay texto seleccionado. */
    highlight(color = lastColor) {
      if (selection.parts.length === 0) return false;
      onHighlight(selection.parts, color);
      setLastColor(color);
      setActiveId(null);
      selection.clear();
      return true;
    },
    remove(id: string) {
      setActiveId(null);
      onDelete(id);
    },
    close() {
      setActiveId(null);
      selection.clear();
    },
  };
}
