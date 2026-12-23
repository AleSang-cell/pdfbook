import { z } from 'zod';
import { removeControlCharacters } from './text';

export const TAG_MAX_LENGTH = 40;
export const MAX_TAGS_PER_BOOK = 20;

export const createTagSchema = z.object({
  name: z
    .string('Ingresá la etiqueta')
    // La misma letra con acento se puede escribir de dos formas: sin esto, parecerían distintas.
    .overwrite((name) => removeControlCharacters(name).normalize('NFC').replace(/\s+/g, ' '))
    .trim()
    .min(1, 'Ingresá la etiqueta')
    .max(TAG_MAX_LENGTH, `La etiqueta no puede tener más de ${TAG_MAX_LENGTH} caracteres`),
});

/** Las etiquetas de un libro. Reemplazan a las que tenía. */
export const tagIdsSchema = z
  .array(z.uuid('La etiqueta no es válida'), 'Las etiquetas no son válidas')
  .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))])
  .refine(({ length }) => length <= MAX_TAGS_PER_BOOK, {
    error: `Un libro no puede tener más de ${MAX_TAGS_PER_BOOK} etiquetas`,
  });

export const tagSchema = z.object({ id: z.uuid(), name: z.string() });
export const tagListSchema = z.array(tagSchema);

export type CreateTagInput = z.input<typeof createTagSchema>;
export type Tag = z.infer<typeof tagSchema>;
