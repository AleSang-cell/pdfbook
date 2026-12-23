import { z } from 'zod';
import { tagIdsSchema, tagSchema } from './tag';
import { removeControlCharacters } from './text';

const MB = 1024 * 1024;
export const MAX_PDF_SIZE = 100 * MB;
/** Una portada de 600 px de ancho pesa unos cientos de KB. */
export const MAX_COVER_SIZE = 2 * MB;

export const TITLE_MAX_LENGTH = 300;
export const AUTHOR_MAX_LENGTH = 200;

const titleSchema = z
  .string('Ingresá el título')
  .overwrite(removeControlCharacters)
  .trim()
  .min(1, 'Ingresá el título')
  .max(TITLE_MAX_LENGTH, `El título no puede tener más de ${TITLE_MAX_LENGTH} caracteres`);

/** El autor es opcional: vacío equivale a `null`. */
const authorSchema = z
  .string('Ingresá un autor válido')
  .overwrite(removeControlCharacters)
  .trim()
  .max(AUTHOR_MAX_LENGTH, `El autor no puede tener más de ${AUTHOR_MAX_LENGTH} caracteres`)
  .transform((author) => author || null)
  .nullable();

/** Campos de texto de la subida. Viajan como `multipart/form-data`, así que llegan como strings. */
export const createBookSchema = z.object({
  title: titleSchema,
  author: authorSchema.default(null),
  pageCount: z
    .string('Falta la cantidad de páginas')
    .regex(/^[1-9]\d{0,5}$/, 'La cantidad de páginas no es válida')
    .transform(Number),
  hasText: z
    .enum(['true', 'false'], 'Falta indicar si el PDF tiene texto')
    .transform((value) => value === 'true'),
  /** Viajan como JSON. */
  tagIds: z
    .string('Las etiquetas no son válidas')
    .transform((value, context): unknown => {
      try {
        return JSON.parse(value);
      } catch {
        context.addIssue({ code: 'custom', message: 'Las etiquetas no son válidas' });
        return z.NEVER;
      }
    })
    .pipe(tagIdsSchema)
    .default([]),
});

/** Lo que se completa a mano al subir un libro. */
export const bookDetailsSchema = createBookSchema.pick({ title: true, author: true });

export const updateBookSchema = z
  .object({
    title: titleSchema.optional(),
    author: authorSchema.optional(),
    tagIds: tagIdsSchema.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'No hay cambios para guardar',
  });

/** Dónde quedó la lectura. No depende del zoom ni del tamaño de la ventana. */
export const readingProgressSchema = z.object({
  /** La página que ocupaba más espacio en pantalla. */
  lastPage: z.int('La página no es válida').min(1, 'La página no es válida'),
  /**
   * Dónde estaba el borde superior de la pantalla, como fracción del alto de `lastPage`. Es negativa
   * si la página empezaba más abajo, con el final de la anterior todavía a la vista.
   */
  lastPosition: z
    .number('La posición no es válida')
    .min(-1, 'La posición no es válida')
    .max(1, 'La posición no es válida'),
});

export const bookSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  author: z.string().nullable(),
  /** En bytes. */
  fileSize: z.number(),
  /** SHA-256 del PDF en hexadecimal. Permite detectar duplicados antes de subir. */
  fileHash: z.string(),
  pageCount: z.number(),
  hasText: z.boolean(),
  /** En orden alfabético. */
  tags: z.array(tagSchema),
  createdAt: z.iso.datetime(),
  /** `null` si todavía no se abrió. */
  progress: readingProgressSchema.extend({ lastReadAt: z.iso.datetime() }).nullable(),
});

export const bookListSchema = z.array(bookSchema);

export type BookDetails = z.infer<typeof bookDetailsSchema>;
export type UpdateBookInput = z.input<typeof updateBookSchema>;
export type ReadingProgress = z.infer<typeof readingProgressSchema>;
export type Book = z.infer<typeof bookSchema>;
