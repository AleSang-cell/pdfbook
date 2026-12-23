import type { Annotation } from '@pdfbook/shared';

export function findBookmark(annotations: readonly Annotation[], page: number) {
  return annotations.find((annotation) => annotation.type === 'bookmark' && annotation.page === page);
}

export function getBookmarkedPages(annotations: readonly Annotation[]): ReadonlySet<number> {
  return new Set(annotations.filter(({ type }) => type === 'bookmark').map(({ page }) => page));
}
