import { z } from 'zod';
import { removeControlCharacters } from './text';

/** Un subrayado con nota es un `highlight` con `note`, no un tipo aparte. */
export const ANNOTATION_TYPES = ['highlight', 'page_note', 'bookmark'] as const;
/** Se guardan por significado: el color que se ve depende de la interfaz. */
export const HIGHLIGHT_COLORS = ['important', 'definition', 'example', 'doubt', 'review'] as const;

export const NOTE_MAX_LENGTH = 10_000;
/** Alcanza para una página entera de letra chica. */
export const HIGHLIGHT_TEXT_MAX_LENGTH = 20_000;
export const HIGHLIGHT_MAX_RECTS = 500;

const typeSchema = z.enum(ANNOTATION_TYPES, 'El tipo no es válido');
const colorSchema = z.enum(HIGHLIGHT_COLORS, 'El color no es válido');

const percentSchema = z
  .number('La posición no es válida')
  .min(0, 'La posición no es válida')
  .max(100, 'La posición no es válida');
const lengthSchema = percentSchema.positive('La posición no es válida');

/** En porcentajes del ancho y del alto de la página, desde la esquina superior izquierda. */
export const rectSchema = z.object({
  x: percentSchema,
  y: percentSchema,
  width: lengthSchema,
  height: lengthSchema,
});

const rectsSchema = z
  .array(rectSchema, 'Falta la posición del subrayado')
  .min(1, 'Falta la posición del subrayado')
  .max(HIGHLIGHT_MAX_RECTS, 'El subrayado es demasiado largo');

const highlightTextSchema = z
  .string('Falta el texto subrayado')
  .overwrite(removeControlCharacters)
  .trim()
  .min(1, 'Falta el texto subrayado')
  .max(HIGHLIGHT_TEXT_MAX_LENGTH, 'El subrayado es demasiado largo');

const noteTextSchema = z
  .string('Escribí la nota')
  // A diferencia de los otros textos, conserva los renglones y las tabulaciones.
  .overwrite((note) => note.replace(/[^\P{Cc}\n\t]+/gu, ''))
  .trim()
  .max(NOTE_MAX_LENGTH, `La nota no puede tener más de ${NOTE_MAX_LENGTH} caracteres`);

const requiredNoteSchema = noteTextSchema.min(1, 'Escribí la nota');
/** En un subrayado la nota es opcional: vacía equivale a `null`. */
const optionalNoteSchema = noteTextSchema.transform((note) => note || null).nullable();

const newAnnotationShape = {
  /** Lo genera el navegador: así, repetir un guardado que falló no duplica la anotación. */
  id: z.uuid('El identificador no es válido'),
  page: z.int('La página no es válida').min(1, 'La página no es válida'),
};

export const createAnnotationSchema = z.discriminatedUnion(
  'type',
  [
    z.object({
      ...newAnnotationShape,
      type: z.literal('highlight'),
      color: colorSchema,
      text: highlightTextSchema,
      rects: rectsSchema,
      note: optionalNoteSchema.default(null),
    }),
    z.object({
      ...newAnnotationShape,
      type: z.literal('page_note'),
      note: requiredNoteSchema,
    }),
    z.object({ ...newAnnotationShape, type: z.literal('bookmark') }),
  ],
  'El tipo no es válido',
);

export const updateHighlightSchema = z
  .object({ color: colorSchema.optional(), note: optionalNoteSchema.optional() })
  .refine(({ color, note }) => color !== undefined || note !== undefined, {
    error: 'No hay cambios para guardar',
  });

export const updatePageNoteSchema = z.object({ note: requiredNoteSchema });

export const annotationFiltersSchema = z.object({
  type: typeSchema.optional(),
  /** Solo los subrayados tienen color. */
  color: colorSchema.optional(),
});

const annotationShape = {
  id: z.uuid(),
  page: z.number(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};

export const annotationSchema = z.discriminatedUnion('type', [
  z.object({
    ...annotationShape,
    type: z.literal('highlight'),
    color: z.enum(HIGHLIGHT_COLORS),
    text: z.string(),
    rects: z.array(rectSchema),
    note: z.string().nullable(),
  }),
  z.object({ ...annotationShape, type: z.literal('page_note'), note: z.string() }),
  z.object({ ...annotationShape, type: z.literal('bookmark') }),
]);

export const annotationListSchema = z.array(annotationSchema);

export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export type Rect = z.infer<typeof rectSchema>;
export type CreateAnnotationInput = z.input<typeof createAnnotationSchema>;
export type UpdateHighlightInput = z.input<typeof updateHighlightSchema>;
export type UpdatePageNoteInput = z.input<typeof updatePageNoteSchema>;
export type Annotation = z.infer<typeof annotationSchema>;
export type AnnotationType = Annotation['type'];
