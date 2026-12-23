import type { HighlightColor } from '@pdfbook/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PageSelection } from '../pdf/read-selection';
import { findBookmark } from './bookmarks';
import type { Highlight } from './highlights';
import { isNotable, toCreateInput, type Notable } from './notes';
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
    /** Si se vacía una nota suelta, la borra y la devuelve como estaba. */
    saveNote(annotation: Notable, text: string): Notable | null {
      const note = text.trim() || null;
      const current = store.getSnapshot().annotations.find(({ id }) => id === annotation.id);
      if (!isNotable(current)) {
        // Es nueva, o el servidor rechazó el subrayado mientras se escribía.
        if (note) store.create(toCreateInput({ ...annotation, note }));
      } else if (current.type === 'page_note' && !note) {
        store.remove(current.id);
        return current;
      } else if (current.note !== note) {
        store.update(current.id, { note });
      }
      return null;
    },
    changeColor: (id: string, color: HighlightColor) => store.update(id, { color }),
    remove: store.remove,
    /** Vuelve a crear una borrada, con el mismo `id`. */
    restore: (annotation: Notable) => void store.create(toCreateInput(annotation)),
    toggleBookmark(page: number) {
      const bookmark = findBookmark(annotations, page);
      if (bookmark) store.remove(bookmark.id);
      else store.create({ id: crypto.randomUUID(), type: 'bookmark', page });
    },
  };
}
