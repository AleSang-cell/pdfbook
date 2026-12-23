import type { HighlightColor } from '@pdfbook/shared';
import { useEffect, useEffectEvent, useRef } from 'react';
import { ColorOptions } from '../annotations/ColorOptions';
import { NoteInput } from '../annotations/NoteInput';
import type { Notable } from '../annotations/notes';

interface EntryEditorProps {
  annotation: Notable;
  onPickColor: (color: HighlightColor) => void;
  onSave: (text: string) => void;
  onClose: (reason: 'keyboard' | 'click') => void;
}

/** Edita una anotación en su lugar de la lista. */
export function EntryEditor({ annotation, onPickColor, onSave, onClose }: EntryEditorProps) {
  const editor = useRef<HTMLDivElement>(null);

  // Un clic afuera la cierra. No alcanza con apretar: al cerrarse, la lista se corre, y el clic no
  // llegaría a lo que se quería tocar.
  const closeWithClick = useEffectEvent(() => onClose('click'));
  useEffect(() => {
    const isInside = ({ target }: Event) =>
      target instanceof Element && editor.current?.contains(target) === true;
    // Cuenta dónde empezó: al seleccionar el texto de la nota, el mouse se puede soltar afuera. Y el
    // clic que abrió el editor empezó antes de que existiera.
    let startedOutside = false;
    const handlePointerDown = (event: Event) => {
      startedOutside = !isInside(event);
    };
    const handleClick = (event: Event) => {
      if (startedOutside && !isInside(event)) closeWithClick();
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('click', handleClick);
    };
  }, []);

  return (
    <div
      ref={editor}
      className="entry-editor"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose('keyboard');
      }}
    >
      {annotation.type === 'highlight' && (
        <div
          className="entry-colors"
          role="group"
          aria-label="Color"
          // El foco sigue en la nota.
          onMouseDown={(event) => event.preventDefault()}
        >
          <ColorOptions currentColor={annotation.color} onPick={onPickColor} />
        </div>
      )}
      <NoteInput annotation={annotation} onSave={onSave} onClose={() => onClose('keyboard')} />
    </div>
  );
}
