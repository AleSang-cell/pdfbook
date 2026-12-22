import { z } from 'zod';

/** Cuerpo de toda respuesta de error de la API. */
export const apiErrorSchema = z.object({
  message: z.string(),
  /** Errores de validación por campo. */
  fields: z.record(z.string(), z.array(z.string()).optional()).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
