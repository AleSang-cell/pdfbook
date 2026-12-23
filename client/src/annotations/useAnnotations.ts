import { useEffect, useState, useSyncExternalStore } from 'react';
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
    toggleBookmark(page: number) {
      const bookmark = findBookmark(annotations, page);
      if (bookmark) store.remove(bookmark.id);
      else store.create({ id: crypto.randomUUID(), type: 'bookmark', page });
    },
  };
}
