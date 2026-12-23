import { NOTE_MAX_LENGTH } from '@pdfbook/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Notable } from './notes';

interface NoteInputProps {
  annotation: Notable;
  /** Mientras está oculto no puede recibir el foco. */
  isVisible?: boolean;
  onSave: (text: string) => void;
  onClose: () => void;
}

/** El texto de la nota. Se guarda solo al cerrarse, de cualquier forma que se cierre. */
export function NoteInput({ annotation, isVisible = true, onSave, onClose }: NoteInputProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(annotation.note ?? '');

  const save = useEffectEvent(() => onSave(text));
  useEffect(() => () => save(), []);

  // Si se cierra la pestaña mientras se escribe, avisa. Mientras tanto intenta guardarla.
  const isUnsaved = text.trim() !== (annotation.note ?? '');
  useEffect(() => {
    if (!isUnsaved) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      save();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isUnsaved]);

  useEffect(() => {
    const element = input.current;
    if (!isVisible || !element) return;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
  }, [isVisible]);

  return (
    <div className="note-input">
      <textarea
        ref={input}
        aria-label={annotation.type === 'highlight' ? 'Nota' : `Nota de la página ${annotation.page}`}
        placeholder="Escribí una nota…"
        maxLength={NOTE_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Al escribir con un método de entrada, Enter confirma la palabra.
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onClose();
        }}
      />
      <p>Enter guarda · Shift + Enter, otro renglón</p>
      {text.length >= NOTE_MAX_LENGTH && (
        <p role="status">Llegaste al máximo de {NOTE_MAX_LENGTH.toLocaleString('es-AR')} caracteres.</p>
      )}
    </div>
  );
}
