import type { Box } from '../pdf/selected-text';
import { getNotePosition } from './note-position';
import { NoteInput } from './NoteInput';
import type { Notable } from './notes';
import { useElementSize } from './useElementSize';

interface NoteEditorProps {
  annotation: Notable;
  first: Box;
  last: Box;
  view: Box;
  pageRight: number;
  onSave: (text: string) => void;
  onClose: () => void;
}

/** La nota abierta en el lector, al lado de lo que comenta. */
export function NoteEditor({ annotation, first, last, view, pageRight, onSave, onClose }: NoteEditorProps) {
  const { ref, size } = useElementSize<HTMLDivElement>();

  return (
    <div
      ref={ref}
      className="note-editor"
      data-color={annotation.type === 'highlight' ? annotation.color : undefined}
      style={
        size
          ? getNotePosition({ first, last, view, pageRight, ...size })
          : { visibility: 'hidden' }
      }
    >
      <NoteInput
        annotation={annotation}
        isVisible={size !== null}
        onSave={onSave}
        onClose={onClose}
      />
    </div>
  );
}
