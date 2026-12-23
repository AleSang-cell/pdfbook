import type { Book } from '@pdfbook/shared';

/** `null` si el libro no se abrió nunca. Llega a 100 recién en la última página. */
export function getProgressPercent({ progress, pageCount }: Pick<Book, 'progress' | 'pageCount'>) {
  if (!progress) return null;
  return Math.max(1, Math.floor((progress.lastPage / pageCount) * 100));
}
