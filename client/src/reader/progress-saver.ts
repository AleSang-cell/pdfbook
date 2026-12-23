import type { ReadingProgress } from '@pdfbook/shared';
import { ApiRequestError } from '../api/client';

const SAVE_DELAY = 1000;
const RETRY_DELAY = 10_000;

function isSame(a: ReadingProgress | null, b: ReadingProgress) {
  return a?.lastPage === b.lastPage && a.lastPosition === b.lastPosition;
}

/** Guarda la posición un rato después del último movimiento, sin molestar si falla. */
export function createProgressSaver(save: (progress: ReadingProgress) => Promise<unknown>) {
  let latest: ReadingProgress | null = null;
  let isSaved = true;
  let isOpen = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay: number) {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  }

  function flush() {
    clearTimeout(timer);
    if (!latest || isSaved) return;
    const progress = latest;
    isSaved = true;
    save(progress).catch((error: unknown) => {
      // Si ya hay una posición más nueva, se guarda esa. Un 4xx va a fallar igual la próxima vez.
      const isRejected =
        error instanceof ApiRequestError && error.status >= 400 && error.status < 500;
      if (!isOpen || latest !== progress || isRejected) return;
      isSaved = false;
      schedule(RETRY_DELAY);
    });
  }

  return {
    open() {
      isOpen = true;
    },
    update(progress: ReadingProgress) {
      if (isSame(latest, progress)) return;
      latest = progress;
      isSaved = false;
      schedule(SAVE_DELAY);
    },
    /** Guarda ya mismo lo que falte. */
    flush,
    close() {
      isOpen = false;
      flush();
    },
  };
}
