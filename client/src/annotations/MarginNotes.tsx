import type { Annotation } from '@pdfbook/shared';
import { useMemo } from 'react';
import { findPagesBetween, getRectBox, type PageView } from '../reader/page-layout';
import { placeMarginNotes } from './note-position';
import { NoteIcon } from './NoteIcon';
import { getNoteAnchor, isNotable, type Notable } from './notes';

interface MarginNotesProps {
  view: PageView;
  annotations: readonly Annotation[];
  /** La que se está editando: no se muestra dos veces. */
  openId: string | null;
  onOpen: (annotation: Notable) => void;
}

/**
 * Las notas de las páginas que están en el DOM: al lado de su subrayado o, si son sueltas, arriba de
 * la página.
 */
export function MarginNotes({ view, annotations, openId, onOpen }: MarginNotesProps) {
  const notable = useMemo(
    () => annotations.filter(isNotable).filter(({ note }) => note),
    [annotations],
  );
  const { layout, scrollTop, width: viewWidth, height } = view;
  const notes = findPagesBetween(layout, scrollTop - height, scrollTop + 2 * height)
    .flatMap((page) => {
      const { right: pageRight } = getRectBox(view, page, { x: 0, y: 0, width: 100, height: 100 });
      return notable
        .filter((annotation) => annotation.page === page)
        .map((annotation) => {
          const { top, left } = getRectBox(view, page, getNoteAnchor(annotation).first);
          return { annotation, top, left, pageRight };
        });
    })
    .sort((a, b) => a.top - b.top || a.left - b.left);
  const places = placeMarginNotes(notes, { viewWidth, bottom: layout.totalHeight });

  return notes.map(({ annotation }, index) => {
    const { id, note } = annotation;
    if (id === openId) return null;
    const { left, top, text } = places[index]!;
    return (
      <button
        key={id}
        className={text ? 'margin-note' : 'margin-note icon'}
        type="button"
        data-color={annotation.type === 'highlight' ? annotation.color : undefined}
        style={{ left, top, width: text?.width }}
        aria-label={`Nota: ${note}`}
        title={text ? undefined : (note ?? undefined)}
        onClick={() => onOpen(annotation)}
      >
        {text ? <span style={{ WebkitLineClamp: text.lines }}>{note}</span> : <NoteIcon />}
      </button>
    );
  });
}
