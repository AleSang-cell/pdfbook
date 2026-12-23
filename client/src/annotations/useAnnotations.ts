import type { HighlightColor } from '@pdfbook/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PageSelection } from '../pdf/read-selection';
import { findBookmark } from './bookmarks';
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
    /** Uno por página: las posiciones son relativas a cada una. */
    addHighlights(parts: PageSelection[], color: HighlightColor) {
      for (const { page, text, rects } of parts) {
        store.create({ id: crypto.randomUUID(), type: 'highlight', page, color, text, rects });
      }
    },
    remove: store.remove,
    toggleBookmark(page: number) {
      const bookmark = findBookmark(annotations, page);
      if (bookmark) store.remove(bookmark.id);
      else store.create({ id: crypto.randomUUID(), type: 'bookmark', page });
    },
  };
}
