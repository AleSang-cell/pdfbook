import { useCallback, useEffect, useState, type RefObject } from 'react';
import { readSelection, type PageSelection } from '../pdf/read-selection';

/** El menú y la nota: un clic ahí no empieza a seleccionar texto del libro. */
export const FLOATING_SELECTOR = '.highlight-menu, .note-editor';

interface SelectionEnd {
  node: Node;
  offset: number;
}

function getSelectionEnd(): SelectionEnd | null {
  const selection = document.getSelection();
  return selection?.focusNode
    ? { node: selection.focusNode, offset: selection.focusOffset }
    : null;
}

function moveSelectionEnd({ node, offset }: SelectionEnd) {
  const selection = document.getSelection();
  if (!selection?.anchorNode || !node.isConnected) return;
  if (selection.focusNode === node && selection.focusOffset === offset) return;
  selection.extend(node, offset);
}

function isOverPage({ clientX, clientY }: PointerEvent) {
  // Mientras se arrastra, Firefox puede informar otro `target`.
  return !!document.elementFromPoint(clientX, clientY)?.closest('.page-slot');
}

/** Lo seleccionado en el libro, por página. Está vacío mientras se arrastra el mouse. */
export function useTextSelection(root: RefObject<HTMLElement | null>, isEnabled: boolean) {
  const [parts, setParts] = useState<PageSelection[]>([]);

  useEffect(() => {
    if (!isEnabled) return;
    let isDragging = false;
    let wasOverPage = false;
    /**
     * Hasta dónde llegaba la selección cuando el mouse salió de las páginas. Sin esto, el navegador la
     * lleva hasta el principio de la página.
     */
    let lastEnd: SelectionEnd | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function update() {
      if (lastEnd) moveSelectionEnd(lastEnd);
      if (!isDragging) lastEnd = null;
      const next = root.current && !isDragging ? readSelection(root.current) : [];
      setParts((current) => (current.length === 0 && next.length === 0 ? current : next));
    }
    // El navegador puede deshacer la selección recién después de soltar el botón.
    function updateLater() {
      if (lastEnd) moveSelectionEnd(lastEnd);
      clearTimeout(timer);
      timer = setTimeout(update);
    }
    function handlePointerDown(event: PointerEvent) {
      const isFloating = event.target instanceof Element && event.target.closest(FLOATING_SELECTOR);
      if (event.button !== 0 || isFloating) return;
      isDragging = true;
      wasOverPage = isOverPage(event);
      lastEnd = null;
    }
    function handlePointerMove(event: PointerEvent) {
      if (!isDragging) return;
      const isOver = isOverPage(event);
      if (isOver) lastEnd = null;
      else if (wasOverPage) lastEnd = getSelectionEnd();
      wasOverPage = isOver;
    }
    function handlePointerEnd() {
      isDragging = false;
      updateLater();
    }

    document.addEventListener('selectionchange', updateLater);
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', handlePointerEnd, true);
    window.addEventListener('pointercancel', handlePointerEnd, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', updateLater);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerup', handlePointerEnd, true);
      window.removeEventListener('pointercancel', handlePointerEnd, true);
    };
  }, [root, isEnabled]);

  const clear = useCallback(() => {
    document.getSelection()?.removeAllRanges();
    setParts([]);
  }, []);

  return { parts, clear };
}
