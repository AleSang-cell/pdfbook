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
import { createPageNoteDraft, isNotable, type Notable } from './notes';
import { FLOATING_SELECTOR, useTextSelection } from './useTextSelection';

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
  /** Uno por página: las posiciones son relativas a cada una. */
  onHighlight: (part: PageSelection, color: HighlightColor) => Highlight;
  onChangeColor: (id: string, color: HighlightColor) => void;
  onDelete: (id: string) => void;
  /** Si se vació una nota suelta, la devuelve: se borró. */
  onSaveNote: (annotation: Notable, text: string) => Notable | null;
  onRestore: (annotation: Notable) => void;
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
  onSaveNote,
  onRestore,
}: UseHighlightingOptions) {
  const highlightsByPage = useMemo(() => groupHighlightsByPage(annotations), [annotations]);
  const selection = useTextSelection(root, isEnabled);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** La anotación cuya nota se está escribiendo. */
  const [noted, setNoted] = useState<Notable | null>(null);
  /** La última que se borró, mientras se puede deshacer. */
  const [deleted, setDeleted] = useState<Notable | null>(null);

  // Cualquier clic afuera del menú o de la nota los cierra. Si es en un subrayado, después abre el
  // suyo.
  const isOpen = activeId !== null || noted !== null;
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = ({ target }: PointerEvent) => {
      if (target instanceof Element && target.closest(FLOATING_SELECTOR)) return;
      setActiveId(null);
      setNoted(null);
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, [isOpen]);

  const findAt = ({ page, x, y }: PagePoint) =>
    findHighlightAt(highlightsByPage.get(page) ?? [], x, y);

  function findNotable(id: string) {
    const annotation = annotations.find((current) => current.id === id);
    return isNotable(annotation) ? annotation : null;
  }

  function findHighlight(id: string | null) {
    const annotation = id === null ? null : findNotable(id);
    return annotation?.type === 'highlight' ? annotation : null;
  }

  const findSame = (part: PageSelection) =>
    findSameHighlight(highlightsByPage.get(part.page) ?? [], part);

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
      for (const part of selection.parts) {
        const same = findSame(part);
        if (same) changeColor(same, color);
        else onHighlight(part, color);
      }
      onLastColorChange(color);
      setActiveId(null);
      selection.clear();
      return true;
    },
    /**
     * Subraya lo seleccionado, si hace falta, y abre su nota. O la del subrayado del menú. Si no hay
     * ninguno, empieza una nota suelta en la página.
     */
    startNote(page: number) {
      // Si abarca dos páginas, la nota va en el primero.
      const [first] = selection.parts.map((part) => findSame(part) ?? onHighlight(part, lastColor));
      setNoted(first ?? findHighlight(activeId) ?? createPageNoteDraft(page));
      setActiveId(null);
      selection.clear();
    },
    /** La de la nota abierta. */
    noted: noted && (findNotable(noted.id) ?? noted),
    openNote(annotation: Notable) {
      setActiveId(null);
      setNoted(annotation);
    },
    addPageNote(page: number) {
      setActiveId(null);
      setNoted(createPageNoteDraft(page));
      selection.clear();
    },
    /**
     * Desde el panel. En un subrayado abre el menú, que lleva a su nota: así también se puede cambiar
     * o borrar uno que está sobre un enlace.
     */
    open(annotation: Notable) {
      const isHighlight = annotation.type === 'highlight';
      setActiveId(isHighlight ? annotation.id : null);
      setNoted(isHighlight ? null : annotation);
      selection.clear();
    },
    saveNote(annotation: Notable, text: string) {
      const removed = onSaveNote(annotation, text);
      if (removed) setDeleted(removed);
    },
    /** La nota se guarda sola al cerrarse. */
    closeNote: () => setNoted(null),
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
