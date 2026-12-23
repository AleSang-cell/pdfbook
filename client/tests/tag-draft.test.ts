import { MAX_TAGS_PER_BOOK, type Tag } from '@pdfbook/shared';
import { expect, test } from 'vitest';
import { addTag, getTagNames, isFull, removeTag, suggestTags, toTagDraft } from '../src/library/tag-draft';

const toTags = (...names: string[]) => names.map((name): Tag => ({ id: name, name }));
const tags = toTags('Álgebra', 'Historia', 'Historia argentina', 'Novela');
const empty = toTagDraft([]);

test('agrega una nueva sin espacios de más, y vacía el texto', () => {
  expect(addTag({ names: ['Novela'], text: 'x' }, '  para   el final ', tags)).toEqual({
    names: ['Novela', 'para el final'],
    text: '',
  });
});

test('usa la que ya existe con otras mayúsculas, y no la repite', () => {
  const draft = addTag(empty, 'HISTORIA', tags);
  expect(draft.names).toEqual(['Historia']);
  expect(addTag(draft, 'historia', tags).names).toEqual(['Historia']);
  // El acento sí distingue.
  expect(addTag(empty, 'algebra', tags).names).toEqual(['algebra']);
});

test('ignora un texto vacío', () => {
  expect(addTag(empty, '   ', tags)).toEqual(empty);
});

test('al guardar cuenta lo que quedó escrito', () => {
  expect(getTagNames({ names: ['Novela'], text: ' Historia ' })).toEqual(['Novela', 'Historia']);
  expect(getTagNames({ names: ['Novela'], text: 'novela' })).toEqual(['Novela']);
});

test('no pasa del máximo por libro', () => {
  const full = toTagDraft(toTags(...Array.from({ length: MAX_TAGS_PER_BOOK }, (_, i) => `n${i}`)));
  expect(isFull(full)).toBe(true);
  expect(addTag(full, 'otra', tags).names).toEqual(full.names);
  expect(isFull(removeTag(full, 'n3'))).toBe(false);
});

test('sugiere las que faltan, sin que importen los acentos', () => {
  const suggest = (names: string[], text: string) =>
    suggestTags({ names, text }, tags).map(({ name }) => name);
  expect(suggest(['Novela'], '')).toEqual(['Álgebra', 'Historia', 'Historia argentina']);
  expect(suggest([], 'alg')).toEqual(['Álgebra']);
  expect(suggest(['Historia'], 'hist')).toEqual(['Historia argentina']);
  expect(suggest([], 'zzz')).toEqual([]);
});
