import type { Book, Tag } from '@pdfbook/shared';

export interface TagUse extends Tag {
  bookCount: number;
}

/**
 * Las etiquetas con la cantidad de libros de cada una, en orden alfabético. `otherTags` suma las que
 * no tiene ningún libro.
 */
export function countTags(books: readonly Book[], otherTags: readonly Tag[] = []): TagUse[] {
  const uses = new Map<string, TagUse>();
  for (const { id, name } of otherTags) uses.set(id, { id, name, bookCount: 0 });
  for (const { tags } of books) {
    for (const { id, name } of tags) {
      const bookCount = (uses.get(id)?.bookCount ?? 0) + 1;
      uses.set(id, { id, name, bookCount });
    }
  }
  return [...uses.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export const hasTag = ({ tags }: Book, tagId: string) => tags.some(({ id }) => id === tagId);
