import type { CreateTagInput, Tag } from "@pdfbook/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { tags } from "../db/schema/index.js";
import { HttpError, validationError } from "../lib/http-error.js";

export const tagColumns = { id: tags.id, name: tags.name };

/** Orden alfabético sin distinguir mayúsculas */
export const tagOrder = sql`lower(${tags.name})`;

export async function listTags(userId: string): Promise<Tag[]> {
  return db.select(tagColumns).from(tags).where(eq(tags.userId, userId)).orderBy(tagOrder, tags.id);
}

export async function createTag(userId: string, input: CreateTagInput): Promise<Tag> {
  // onConflictDoNothing en vez de consultar antes: evita la carrera entre dos altas iguales.
  // El único unique de la tabla es (user_id, lower(name))
  const [created] = await db
    .insert(tags)
    .values({ userId, name: input.name })
    .onConflictDoNothing()
    .returning(tagColumns);
  if (!created) {
    throw new HttpError(409, "TAG_NAME_TAKEN", "Ya tenés una etiqueta con ese nombre");
  }
  return created;
}

/** Falla con 400 si alguna etiqueta no existe o es de otro usuario */
export async function assertTagsOwned(userId: string, tagIds: readonly string[]): Promise<void> {
  if (tagIds.length === 0) return;
  const owned = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.userId, userId), inArray(tags.id, [...tagIds])));
  if (owned.length !== tagIds.length) {
    throw unknownTags();
  }
}

export const unknownTags = () => validationError({ tagIds: ["Alguna etiqueta no existe"] });
