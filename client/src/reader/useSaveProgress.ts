import { useEffect, useState } from 'react';
import { saveProgress } from '../api/books';
import { createProgressSaver } from './progress-saver';

/** Devuelve la función que recibe cada cambio de posición. Guarda sola, también al salir. */
export function useSaveProgress(bookId: string) {
  const [saver] = useState(() => createProgressSaver((progress) => saveProgress(bookId, progress)));

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') saver.flush();
    };
    saver.open();
    // Al cerrar o recargar la pestaña no se desmonta nada: estos son los últimos avisos.
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', saver.flush);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', saver.flush);
      saver.close();
    };
  }, [saver]);

  return saver.update;
}
