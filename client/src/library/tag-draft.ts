import { createTagSchema, MAX_TAGS_PER_BOOK, type Tag } from '@pdfbook/shared';
import { foldQuery } from '../pdf/fold-text';

/** Las etiquetas de un libro mientras se eligen. Las nuevas se crean recién al guardarlo. */
export interface TagDraft {
  names: string[];
  /** Lo que se está escribiendo. */
  text: string;
}

const MAX_SUGGESTIONS = 8;

export const toTagDraft = (tags: readonly Tag[]): TagDraft => ({
  names: tags.map(({ name }) => name),
  text: '',
});

/** Los acentos sí distinguen, como en el servidor. */
const isSameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const isFull = ({ names }: TagDraft) => names.length >= MAX_TAGS_PER_BOOK;

/** Agrega una y vacía el texto. Si ya existe con otras mayúsculas, usa la que hay. */
export function addTag(draft: TagDraft, text: string, tags: readonly Tag[]): TagDraft {
  const { success, data } = createTagSchema.safeParse({ name: text });
  if (!success || isFull(draft)) return { ...draft, text: '' };
  const name = tags.find((tag) => isSameName(tag.name, data.name))?.name ?? data.name;
  const isRepeated = draft.names.some((current) => isSameName(current, name));
  return { names: isRepeated ? draft.names : [...draft.names, name], text: '' };
}

export const removeTag = (draft: TagDraft, name: string): TagDraft => ({
  ...draft,
  names: draft.names.filter((current) => current !== name),
});

/** Incluye lo que quedó escrito sin agregar. */
export const getTagNames = (draft: TagDraft) => addTag(draft, draft.text, []).names;

/** Las que ya existen y se pueden agregar, según lo que se escribe. */
export function suggestTags({ names, text }: TagDraft, tags: readonly Tag[]) {
  const query = foldQuery(text);
  return tags
    .filter(({ name }) => !names.some((current) => isSameName(current, name)))
    .filter(({ name }) => foldQuery(name).includes(query))
    .slice(0, MAX_SUGGESTIONS);
}
