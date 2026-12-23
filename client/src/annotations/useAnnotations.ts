import type { CreateAnnotationInput, HighlightColor } from '@pdfbook/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PageSelection } from '../pdf/read-selection';
import { findBookmark } from './bookmarks';
import { toHighlightInput, type Highlight } from './highlights';
import { openAnnotations } from './open-annotations';

/** Para abrir otro libro hay que volver a montar el componente. */
export function useAnnotations(bookId: string) {
  const [store] = useState(() => openAnnotations(bookId));
  const { annotations, isLoaded, error } = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    void store.load();
  }, [store]);

  return {
    annotations,
    /** Hasta entonces no se sabe qué páginas tienen marcador. */
    isLoaded,
    error,
    retry: store.retry,
    addHighlight({ page, text, rects }: PageSelection, color: HighlightColor) {
      const id = crypto.randomUUID();
      const input = { id, type: 'highlight' as const, page, color, text, rects, note: null };
      return store.create(input) as Highlight;
    },
    saveNote(highlight: Highlight, text: string) {
      const note = text.trim() || null;
      const current = store.getSnapshot().annotations.find(({ id }) => id === highlight.id);
      if (current?.type === 'highlight') {
        if (current.note !== note) store.update(highlight.id, { note });
      } else if (note) {
        // El servidor rechazó el subrayado mientras se escribía.
        store.create({ ...toHighlightInput(highlight), note } as CreateAnnotationInput);
      }
    },
    changeColor: (id: string, color: HighlightColor) => store.update(id, { color }),
    remove: store.remove,
    /** Vuelve a crear uno borrado, con el mismo `id`. */
    restoreHighlight: (highlight: Highlight) => void store.create(toHighlightInput(highlight)),
    toggleBookmark(page: number) {
      const bookmark = findBookmark(annotations, page);
      if (bookmark) store.remove(bookmark.id);
      else store.create({ id: crypto.randomUUID(), type: 'bookmark', page });
    },
  };
}
