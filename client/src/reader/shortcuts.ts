import type { PageStep } from './page-layout';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

export function isFindShortcut({ key, ctrlKey, metaKey, altKey, shiftKey }: KeyPress) {
  return (ctrlKey || metaKey) && !shiftKey && !altKey && key.toLowerCase() === 'f';
}

/** La letra de un atajo sin modificadores, en minúscula, o `null`. */
export function getPlainKey({ key, ctrlKey, metaKey, altKey }: KeyPress) {
  return ctrlKey || metaKey || altKey || key.length !== 1 ? null : key.toLowerCase();
}

/** Hacia dónde pasar de página con las flechas, o `null`. Con Alt, el navegador vuelve atrás. */
export function getPageStep({
  key,
  ctrlKey,
  metaKey,
  altKey,
  shiftKey,
}: KeyPress): PageStep | null {
  if (ctrlKey || metaKey || altKey || shiftKey) return null;
  if (key === 'ArrowRight') return 1;
  return key === 'ArrowLeft' ? -1 : null;
}

/** Mientras se escribe, las letras son texto. */
export function isTyping(target: EventTarget | null) {
  return (
    target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable]') !== null
  );
}
