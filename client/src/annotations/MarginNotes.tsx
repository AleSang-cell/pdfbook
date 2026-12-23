import {
  findPagesBetween,
  getRectBox,
  type PageView,
} from '../reader/page-layout';
import type { Highlight } from './highlights';
import { placeMarginNotes } from './note-position';
import { NoteIcon } from './NoteIcon';

interface MarginNotesProps {
  view: PageView;
  highlightsByPage: ReadonlyMap<number, readonly Highlight[]>;
  /** La que se está editando: no se muestra dos veces. */
  openId: string | null;
  onOpen: (highlight: Highlight) => void;
}

/** Las notas de las páginas que están en el DOM, al lado de su subrayado. */
export function MarginNotes({ view, highlightsByPage, openId, onOpen }: MarginNotesProps) {
  const { layout, scrollTop, width: viewWidth, height } = view;
  const notes = findPagesBetween(layout, scrollTop - height, scrollTop + 2 * height)
    .flatMap((page) => {
      const { right: pageRight } = getRectBox(view, page, { x: 0, y: 0, width: 100, height: 100 });
      return (highlightsByPage.get(page) ?? [])
        .filter(({ note }) => note)
        .map((highlight) => {
          const { top, left } = getRectBox(view, page, highlight.rects[0]!);
          return { highlight, top, left, pageRight };
        });
    })
    .sort((a, b) => a.top - b.top || a.left - b.left);
  const places = placeMarginNotes(notes, { viewWidth, bottom: layout.totalHeight });

  return notes.map(({ highlight }, index) => {
    const { id, color, note } = highlight;
    if (id === openId) return null;
    const { left, top, text } = places[index]!;
    return (
      <button
        key={id}
        className={text ? 'margin-note' : 'margin-note icon'}
        type="button"
        data-color={color}
        style={{ left, top, width: text?.width }}
        aria-label={`Nota: ${note}`}
        title={text ? undefined : (note ?? undefined)}
        onClick={() => onOpen(highlight)}
      >
        {text ? <span style={{ WebkitLineClamp: text.lines }}>{note}</span> : <NoteIcon />}
      </button>
    );
  });
}
