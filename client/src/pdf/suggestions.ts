import { AUTHOR_MAX_LENGTH, TITLE_MAX_LENGTH } from '@pdfbook/shared';

function cleanMetadata(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return '';
  return value.replace(/\p{Cc}+/gu, ' ').trim().slice(0, maxLength);
}

/** El título de los metadatos o, si no hay, el nombre del archivo sin la extensión. */
export function suggestTitle(metadataTitle: unknown, fileName: string) {
  return (
    cleanMetadata(metadataTitle, TITLE_MAX_LENGTH) ||
    cleanMetadata(fileName.replace(/\.pdf$/i, ''), TITLE_MAX_LENGTH)
  );
}

export function suggestAuthor(metadataAuthor: unknown) {
  return cleanMetadata(metadataAuthor, AUTHOR_MAX_LENGTH);
}

/** Elige hasta `max` páginas repartidas por el libro, siempre con la primera y la última. */
export function pickSamplePages(pageCount: number, max = 10) {
  const count = Math.min(pageCount, max);
  if (count <= 1) return count === 1 ? [1] : [];
  return Array.from({ length: count }, (_, index) =>
    Math.round(1 + (index * (pageCount - 1)) / (count - 1)),
  );
}
