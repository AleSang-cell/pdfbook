import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const HIDE_DELAY = 2500;

/** La están usando: tiene el mouse encima o el foco del teclado. */
function isInUse(element: HTMLElement | null) {
  return element !== null && (element.matches(':hover') || !!element.querySelector(':focus-visible'));
}

/** Oculta el elemento unos segundos después de llamar a `show`, salvo que se esté usando. */
export function useAutoHide(ref: RefObject<HTMLElement | null>, isPinned: boolean) {
  const [isShown, setIsShown] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hideLater = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(function hide() {
      if (isInUse(ref.current)) timer.current = setTimeout(hide, HIDE_DELAY);
      else setIsShown(false);
    }, HIDE_DELAY);
  }, [ref]);

  const show = useCallback(() => {
    setIsShown(true);
    hideLater();
  }, [hideLater]);

  // Al dejar de estar fija, vuelve a contar.
  useEffect(() => {
    if (!isPinned) hideLater();
    return () => clearTimeout(timer.current);
  }, [isPinned, hideLater]);

  return { isVisible: isPinned || isShown, show };
}
