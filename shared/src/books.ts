import { z } from "zod";
import type { Tag } from "./tags.js";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
export const PDF_MIME_TYPE = "application/pdf";
export const COVER_MIME_TYPE = "image/webp";
/** La portada es una imagen chica generada en el navegador */
export const COVER_MAX_BYTES = 2 * 1024 * 1024;
export const TITLE_MAX = 300;
export const AUTHOR_MAX = 300;

const bodyError = { error: "El cuerpo de la solicitud debe ser un objeto JSON" };

const titleSchema = z
  .string({ error: "El título es obligatorio" })
  .trim()
  .min(1, { error: "El título es obligatorio" })
  .max(TITLE_MAX, { error: `El título puede tener hasta ${TITLE_MAX} caracteres` });

// Vacío o solo espacios cuenta como "sin autor": se guarda null
const authorSchema = z
  .string({ error: "El autor tiene que ser un texto" })
  .trim()
  .max(AUTHOR_MAX, { error: `El autor puede tener hasta ${AUTHOR_MAX} caracteres` })
  .transform((author) => author || null)
  .nullable();

const tagIdsSchema = z
  .array(z.uuid({ error: "La etiqueta no es válida" }), {
    error: "Las etiquetas tienen que ser una lista",
  })
  .refine((ids) => new Set(ids).size === ids.length, {
    error: "Hay etiquetas repetidas",
  });

/** Datos que manda el cliente junto con el PDF y la portada al subir un libro */
export const bookUploadMetaSchema = z.object(
  {
    title: titleSchema,
    author: authorSchema.optional(),
    pageCount: z
      .number({ error: "La cantidad de páginas tiene que ser un número" })
      .int({ error: "La cantidad de páginas tiene que ser un número entero" })
      .min(1, { error: "El libro tiene que tener al menos una página" }),
    hasText: z.boolean({ error: "Falta indicar si el PDF tiene texto" }),
    tagIds: tagIdsSchema.optional(),
  },
  bodyError,
);

export const bookUpdateSchema = z
  .object(
    {
      title: titleSchema.optional(),
      author: authorSchema.optional(),
      tagIds: tagIdsSchema.optional(),
    },
    bodyError,
  )
  .refine(
    (data) => data.title !== undefined || data.author !== undefined || data.tagIds !== undefined,
    { error: "No hay nada para actualizar" },
  );

export type BookUploadMeta = z.infer<typeof bookUploadMetaSchema>;
export type BookUpdate = z.infer<typeof bookUpdateSchema>;

/** `details` del error DUPLICATE_BOOK: el libro que ya está en la biblioteca */
export type DuplicateBookDetails = { bookId: string };

/** Libro tal como lo devuelve la API (sin rutas de disco ni hash) */
export type Book = {
  id: string;
  title: string;
  author: string | null;
  pageCount: number;
  /** En bytes */
  fileSize: number;
  hasText: boolean;
  lastPage: number;
  /** Fracción 0–1 dentro de lastPage */
  lastPosition: number;
  /** Fecha en formato ISO 8601 */
  createdAt: string;
  /** Fecha en formato ISO 8601, o null si nunca se abrió */
  lastReadAt: string | null;
  tags: Tag[];
};
