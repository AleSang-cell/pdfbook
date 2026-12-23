import type { Book, Tag } from '@pdfbook/shared';
import { expect, test } from 'vitest';
import { countTags, hasTag } from '../src/library/tag-filter';

const [algebra, historia, novela, zen] = ['Álgebra', 'historia', 'Novela', 'Zen'].map(
  (name): Tag => ({ id: name, name }),
) as [Tag, Tag, Tag, Tag];
const books = [{ tags: [historia, novela] }, { tags: [algebra, historia] }, { tags: [] }] as unknown as Book[];

test('cuenta los libros de cada etiqueta, en orden alfabético', () => {
  expect(countTags(books).map(({ name, bookCount }) => [name, bookCount])).toEqual([
    ['Álgebra', 1],
    ['historia', 2],
    ['Novela', 1],
  ]);
  expect(countTags([])).toEqual([]);
});

test('suma las que no tiene ningún libro, sin repetir', () => {
  const all = countTags(books, [zen, historia]);
  expect(all.map(({ name, bookCount }) => [name, bookCount])).toEqual([
    ['Álgebra', 1],
    ['historia', 2],
    ['Novela', 1],
    ['Zen', 0],
  ]);
});

test('reconoce los libros de una etiqueta', () => {
  expect(books.map((book) => hasTag(book, historia.id))).toEqual([true, true, false]);
});
