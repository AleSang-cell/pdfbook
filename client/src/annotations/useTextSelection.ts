import { useCallback, useEffect, useState, type RefObject } from 'react';
import { readSelection, type PageSelection } from '../pdf/read-selection';
import { createTextFinder, isOverText, type TextPosition } from '../pdf/text-position';

/** El menú y la nota: un clic ahí no empieza a seleccionar texto del libro. */
export const FLOATING_SELECTOR = '.highlight-menu, .note-editor';

/** Con menos movimiento es un clic. */
const DRAG_DISTANCE = 4;

function moveSelectionEnd({ node, offset }: TextPosition) {
  const selection = document.getSelection();
  if (!selection?.anchorNode || !node.isConnected) return;
  if (selection.focusNode === node && selection.focusOffset === offset) return;
  selection.extend(node, offset);
}

/** Lo seleccionado en el libro, por página. Está vacío mientras se arrastra el mouse. */
export function useTextSelection(root: RefObject<HTMLElement | null>, isEnabled: boolean) {
  const [parts, setParts] = useState<PageSelection[]>([]);

  useEffect(() => {
    if (!isEnabled) return;
    let isDragging = false;
    let findText: ReturnType<typeof createTextFinder> | null = null;
    let pointer = { x: 0, y: 0 };
    /** Dónde se apretó el botón, si no fue sobre el texto: ahí el navegador no empieza a seleccionar. */
    let blankStart: { x: number; y: number } | null = null;
    /**
     * Hasta dónde llega la selección mientras el mouse no está sobre el texto. Sin esto, queda quieta
     * en los márgenes y entre los párrafos, y afuera de las páginas el navegador la lleva al principio.
     */
    let lastEnd: TextPosition | null = null;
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
    function followPointer() {
      if (!isDragging || !findText) return;
      const { x, y } = pointer;
      if (blankStart) {
        if (Math.hypot(x - blankStart.x, y - blankStart.y) < DRAG_DISTANCE) return;
        const start = findText(blankStart.x, blankStart.y);
        blankStart = null;
        if (start) document.getSelection()?.collapse(start.node, start.offset);
      }
      lastEnd = isOverText(x, y) ? null : findText(x, y);
      if (lastEnd) moveSelectionEnd(lastEnd);
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (event.button !== 0 || target?.closest(FLOATING_SELECTOR)) return;
      const page = target?.closest('.page-slot');
      isDragging = true;
      lastEnd = null;
      pointer = { x: event.clientX, y: event.clientY };
      const isBlank =
        page && !event.shiftKey && !target?.closest('a') && !isOverText(pointer.x, pointer.y);
      blankStart = isBlank ? pointer : null;
      findText = page && root.current ? createTextFinder(root.current) : null;
      // Si no, sobre lo ya seleccionado el navegador no empieza una selección nueva.
      if (findText && !event.shiftKey) document.getSelection()?.removeAllRanges();
    }
    function handlePointerMove(event: PointerEvent) {
      pointer = { x: event.clientX, y: event.clientY };
      followPointer();
    }
    /** Arrastrar lo ya seleccionado, como para llevarlo a otro lado, cortaría la selección. */
    function handleDragStart(event: DragEvent) {
      if (findText && isDragging) event.preventDefault();
    }
    function handlePointerEnd() {
      isDragging = false;
      findText = null;
      updateLater();
    }

    document.addEventListener('selectionchange', updateLater);
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('dragstart', handleDragStart, true);
    // Con la rueda, el texto se mueve y el mouse no.
    window.addEventListener('scroll', followPointer, true);
    window.addEventListener('pointerup', handlePointerEnd, true);
    window.addEventListener('pointercancel', handlePointerEnd, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', updateLater);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('dragstart', handleDragStart, true);
      window.removeEventListener('scroll', followPointer, true);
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
