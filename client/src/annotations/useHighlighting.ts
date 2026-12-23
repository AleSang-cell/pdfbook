import type { Annotation, HighlightColor, Rect } from '@pdfbook/shared';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { PageSelection } from '../pdf/read-selection';
import type { PagePoint } from '../reader/page-layout';
import {
  findHighlightAt,
  findSameHighlight,
  groupHighlightsByPage,
  type Highlight,
} from './highlights';
import { useTextSelection } from './useTextSelection';

interface PagePlace {
  page: number;
  rect: Rect;
}

/** Lo que muestra el menú: texto recién seleccionado o un subrayado que ya existe. */
export interface HighlightTarget {
  /** `null` si es texto recién seleccionado. */
  id: string | null;
  /** El del subrayado, o el que usa el atajo si es texto recién seleccionado. */
  color: HighlightColor;
  text: string;
  first: PagePlace;
  last: PagePlace;
}

function toTarget(
  id: string | null,
  color: HighlightColor,
  parts: PageSelection[],
): HighlightTarget | null {
  const first = parts[0];
  const last = parts.at(-1);
  if (!first || !last) return null;
  return {
    id,
    color,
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
  lastColor: HighlightColor;
  onLastColorChange: (color: HighlightColor) => void;
  onHighlight: (parts: PageSelection[], color: HighlightColor) => void;
  onChangeColor: (id: string, color: HighlightColor) => void;
  onDelete: (id: string) => void;
  onRestore: (highlight: Highlight) => void;
}

export function useHighlighting({
  root,
  annotations,
  isEnabled,
  lastColor,
  onLastColorChange,
  onHighlight,
  onChangeColor,
  onDelete,
  onRestore,
}: UseHighlightingOptions) {
  const highlightsByPage = useMemo(() => groupHighlightsByPage(annotations), [annotations]);
  const selection = useTextSelection(root, isEnabled);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** El último que se borró, mientras se puede deshacer. */
  const [deleted, setDeleted] = useState<Highlight | null>(null);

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

  function findHighlight(id: string | null) {
    const annotation = annotations.find((current) => current.id === id);
    return annotation?.type === 'highlight' ? annotation : null;
  }

  function getTarget() {
    if (selection.parts.length > 0) return toTarget(null, lastColor, selection.parts);
    const active = findHighlight(activeId);
    return active && toTarget(active.id, active.color, [active]);
  }

  function changeColor(highlight: Highlight, color: HighlightColor) {
    if (highlight.color !== color) onChangeColor(highlight.id, color);
  }

  return {
    highlightsByPage,
    target: getTarget(),
    deleted,
    hasHighlightAt: (point: PagePoint) => findAt(point) !== undefined,
    openAt: (point: PagePoint) => setActiveId(findAt(point)?.id ?? null),
    /** Devuelve `false` si no hay texto seleccionado. */
    highlight(color = lastColor) {
      if (selection.parts.length === 0) return false;
      const newParts = selection.parts.filter((part) => {
        const same = findSameHighlight(highlightsByPage.get(part.page) ?? [], part);
        if (same) changeColor(same, color);
        return !same;
      });
      onHighlight(newParts, color);
      onLastColorChange(color);
      setActiveId(null);
      selection.clear();
      return true;
    },
    recolor(id: string, color: HighlightColor) {
      const highlight = findHighlight(id);
      if (highlight) changeColor(highlight, color);
      onLastColorChange(color);
      setActiveId(null);
    },
    remove(id: string) {
      setActiveId(null);
      setDeleted(findHighlight(id));
      onDelete(id);
    },
    undoRemove() {
      if (deleted) onRestore(deleted);
      setDeleted(null);
    },
    forgetDeleted: () => setDeleted(null),
    close() {
      setActiveId(null);
      selection.clear();
    },
  };
}
