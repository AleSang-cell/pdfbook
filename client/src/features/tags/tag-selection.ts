import { tagNameSchema, type Tag } from "@pdfbook/shared";
import { ApiRequestError } from "../../lib/api";

/**
 * Etiquetas elegidas en el formulario de subida: las que ya existen (por id) y las nuevas
 * (por nombre), que se crean recién al confirmar.
 */
export type TagSelection = {
  selectedIds: string[];
  newNames: string[];
};

export const emptyTagSelection: TagSelection = { selectedIds: [], newNames: [] };

/** Mismo criterio que el server: el nombre es único por usuario sin distinguir mayúsculas */
export const tagKey = (name: string) => name.trim().toLowerCase();

/** Por nombre sin distinguir mayúsculas, como GET /tags */
export function sortTags(tags: readonly Tag[]): Tag[] {
  return [...tags].sort(
    (a, b) =>
      tagKey(a.name).localeCompare(tagKey(b.name), "es") ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export const tagSelectionFromTags = (tags: readonly Tag[]): TagSelection => ({
  selectedIds: tags.map((tag) => tag.id),
  newNames: [],
});

export const findTagByName = (tags: readonly Tag[], name: string) =>
  tags.find((tag) => tagKey(tag.name) === tagKey(name));

export function toggleTag(selection: TagSelection, tagId: string): TagSelection {
  const selected = selection.selectedIds.includes(tagId);
  return {
    ...selection,
    selectedIds: selected
      ? selection.selectedIds.filter((id) => id !== tagId)
      : [...selection.selectedIds, tagId],
  };
}

export function removeNewTag(selection: TagSelection, name: string): TagSelection {
  return { ...selection, newNames: selection.newNames.filter((n) => tagKey(n) !== tagKey(name)) };
}

export type AddTagResult = { ok: true; selection: TagSelection } | { ok: false; error: string };

/**
 * Agrega lo escrito en el campo de etiqueta nueva. Si coincide con una existente, la elige;
 * si coincide con una nueva ya agregada, no hace nada.
 */
export function addTagByName(
  selection: TagSelection,
  existing: readonly Tag[],
  rawName: string,
): AddTagResult {
  const parsed = tagNameSchema.safeParse(rawName);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "La etiqueta no es válida" };
  }
  const name = parsed.data;

  const match = findTagByName(existing, name);
  if (match) {
    if (selection.selectedIds.includes(match.id)) return { ok: true, selection };
    return {
      ok: true,
      selection: { ...selection, selectedIds: [...selection.selectedIds, match.id] },
    };
  }
  if (selection.newNames.some((n) => tagKey(n) === tagKey(name))) return { ok: true, selection };
  return { ok: true, selection: { ...selection, newNames: [...selection.newNames, name] } };
}

export type TagsApi = {
  createTag: (name: string) => Promise<Tag>;
  listTags: () => Promise<Tag[]>;
};

/**
 * Crea las etiquetas nuevas y devuelve los ids de todas las elegidas, sin repetir, más la
 * lista de etiquetas actualizada. Si una nueva ya existe (TAG_NAME_TAKEN, ej. creada desde
 * otra pestaña o en un intento anterior), recarga la lista y usa la existente.
 */
export async function resolveTagIds(
  selection: TagSelection,
  existing: readonly Tag[],
  api: TagsApi,
): Promise<{ tagIds: string[]; tags: Tag[] }> {
  let tags = [...existing];
  const ids = [...selection.selectedIds];

  for (const name of selection.newNames) {
    let tag = findTagByName(tags, name);
    if (!tag) {
      try {
        tag = await api.createTag(name);
        tags = [...tags, tag];
      } catch (error) {
        if (!(error instanceof ApiRequestError) || error.error.code !== "TAG_NAME_TAKEN") {
          throw error;
        }
        tags = await api.listTags();
        tag = findTagByName(tags, name);
        if (!tag) throw error;
      }
    }
    ids.push(tag.id);
  }

  return { tagIds: [...new Set(ids)], tags };
}
